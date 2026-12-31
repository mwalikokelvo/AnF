package com.coucou.workspace;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** Trust rules for marketplace themes. Mirrors windows/src-tauri/src/addons.rs; keep the two in step. No Android imports so a plain JVM can test it. */
final class AddonRules {
  static final String REGISTRY="https://raw.githubusercontent.com/mwalikokelvo/AnF/main/marketplace/registry.json";
  static final String PREFIX="https://raw.githubusercontent.com/mwalikokelvo/AnF/main/marketplace/";
  private AddonRules(){}
  private static int bytes(String s){return s.getBytes(StandardCharsets.UTF_8).length;}
  /** ASCII-only lowercase, like Rust's to_ascii_lowercase, so non-ASCII text cannot change what is matched. */
  private static String lower(String s){StringBuilder b=new StringBuilder(s.length());for(int i=0;i<s.length();i++){char c=s.charAt(i);b.append(c>='A'&&c<='Z'?(char)(c+32):c);}return b.toString();}
  static boolean validId(String id){
    if(id==null||id.isEmpty()||id.length()>64)return false;
    char first=id.charAt(0);if(!((first>='a'&&first<='z')||(first>='0'&&first<='9')))return false;
    for(int i=0;i<id.length();i++){char c=id.charAt(i);if(!((c>='a'&&c<='z')||(c>='0'&&c<='9')||c=='-'))return false;}
    return true;
  }
  private static boolean hex64(String s){if(s==null||s.length()!=64)return false;for(int i=0;i<64;i++){char c=s.charAt(i);if(!((c>='0'&&c<='9')||(c>='a'&&c<='f')||(c>='A'&&c<='F')))return false;}return true;}
  /** True when a registry entry may be shown or installed. */
  static boolean trusted(String id,String type,String url,String sha256,String name,String description,String version,String author){
    if(!validId(id))return false;
    if(!("theme".equals(type)||"variety".equals(type)||"font".equals(type)||"skill".equals(type)||"connector".equals(type)||"agent".equals(type)||"plugin".equals(type)||"companion-app".equals(type)))return false;
    if(url==null||!url.startsWith(PREFIX))return false;
    String tail=url.substring(PREFIX.length());
    if(tail.isEmpty()||tail.contains("..")||tail.indexOf('?')>=0||tail.indexOf('#')>=0||tail.indexOf('\\')>=0||tail.indexOf('@')>=0||!hex64(sha256))return false;
    return name!=null&&description!=null&&version!=null&&author!=null&&bytes(name)<=80&&bytes(description)<=400&&bytes(version)<=20&&bytes(author)<=80;
  }
  /** Licence fields: optional generally, required for fonts; licenceUrl must stay under the marketplace prefix. */
  static boolean trusted(String id,String type,String url,String sha256,String name,String description,String version,String author,String licence,String licenceUrl,String fontFamily){
    if(!trusted(id,type,url,sha256,name,description,version,author))return false;
    if(licence==null||licenceUrl==null||fontFamily==null)return false;
    if(bytes(licence)>40||bytes(fontFamily)>60)return false;
    for(int i=0;i<fontFamily.length();i++){char c=fontFamily.charAt(i);if(!((c>='a'&&c<='z')||(c>='A'&&c<='Z')||(c>='0'&&c<='9')||c==' '||c=='-'))return false;}
    if(!licenceUrl.isEmpty()){
      if(!licenceUrl.startsWith(PREFIX))return false;
      String tail=licenceUrl.substring(PREFIX.length());
      if(tail.isEmpty()||tail.contains("..")||tail.indexOf('?')>=0||tail.indexOf('#')>=0||tail.indexOf('\\')>=0||tail.indexOf('@')>=0)return false;
    }
    return !"font".equals(type)||(!licence.isEmpty()&&!licenceUrl.isEmpty()&&!fontFamily.isEmpty());
  }
  static boolean installable(String type){return "theme".equals(type)||"variety".equals(type)||"font".equals(type)||"skill".equals(type)||"connector".equals(type)||"agent".equals(type);}
  static int cssCap(String kind){return "font".equals(kind)?700_000:200_000;}
  private static String stripComments(String css){StringBuilder out=new StringBuilder();int i=0;while(true){int j=css.indexOf("/*",i);if(j<0){out.append(css.substring(i));break;}out.append(css.substring(i,j));int k=css.indexOf("*/",j+2);if(k<0)break;i=k+2;}return out.toString();}
  /** A theme may restyle AnF but not load anything: no @import, no @font-face, no url() except data:.
   *  Fonts (kind "font" only) may embed @font-face sources as data:font/woff2;base64, at most 4 faces,
   *  under a larger cap; every url() in a font file must be one of those. Returns null when fine. */
  static String checkCss(String css){return checkCss(css,"theme");}
  static String checkCss(String css,String kind){
    int cap=cssCap(kind);
    if(bytes(css)>cap)return "Add-on CSS is larger than "+(cap/1000)+" KB.";
    String low=lower(stripComments(css));
    if(low.indexOf('\\')>=0)return "Themes cannot use backslash escapes.";
    if(low.contains("@import"))return "Themes cannot use @import.";
    for(String banned:new String[]{"image-set","src(","image(","cross-fade("})if(low.contains(banned))return "Themes cannot use "+banned+".";
    if(!"font".equals(kind)){
      if(low.contains("@font-face"))return "Themes cannot use @font-face.";
      String[] parts=low.split("url\\(",-1);
      for(int i=1;i<parts.length;i++){
        String part=parts[i];int start=0;
        while(start<part.length()&&Character.isWhitespace(part.charAt(start)))start++;
        while(start<part.length()&&(part.charAt(start)=='"'||part.charAt(start)=='\''))start++;
        if(!part.startsWith("data:",start))return "Themes can only use url(data:\u2026).";
      }
      return null;
    }
    int faces=0;for(int i=low.indexOf("@font-face");i>=0;i=low.indexOf("@font-face",i+1))faces++;
    if(faces==0||faces>4)return "A font needs 1 to 4 @font-face blocks.";
    if(low.contains("local("))return "Fonts cannot use local().";
    String[] parts=low.split("url\\(",-1);
    if(parts.length-1!=faces)return "Every font @font-face needs exactly one embedded WOFF2.";
    for(int i=1;i<parts.length;i++){
      int end=parts[i].indexOf(')');if(end<0)return "Font url() is not closed.";
      String inner=parts[i].substring(0,end);
      String prefix="data:font/woff2;base64,";
      if(!inner.startsWith(prefix))return "Fonts can only embed url(data:font/woff2;base64,\u2026).";
      String payload=inner.substring(prefix.length());
      if(payload.isEmpty())return "Font payload is not base64.";
      for(int j=0;j<payload.length();j++){char c=payload.charAt(j);
        if(!((c>='a'&&c<='z')||(c>='A'&&c<='Z')||(c>='0'&&c<='9')||c=='+'||c=='/'||c=='='))return "Font payload is not base64.";}
    }
    String[] blocks=low.split("@font-face",-1);
    for(int i=1;i<blocks.length;i++){
      String b=blocks[i].trim();
      if(!b.startsWith("{"))return "Font @font-face block is malformed.";
      int close=b.indexOf('}');if(close<0)return "Font @font-face block is not closed.";
      if(!b.substring(0,close).contains("url(data:font/woff2;base64,"))return "Font @font-face must embed its WOFF2.";
    }
    return null;
  }
  /** Declarative packs are data, never code. Returns null when fine, else the reason. No org.json: plain-JVM testable. */
  private static String jsonField(String body,String key){
    java.util.regex.Matcher m=java.util.regex.Pattern.compile("\""+key+"\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"").matcher(body);
    return m.find()?m.group(1):null;
  }
  static String checkPack(String id,String kind,String body){
    if(bytes(body)>200_000)return "Pack is larger than 200 KB.";
    String t=body.trim();if(!t.startsWith("{")||!t.endsWith("}"))return "Pack is not valid JSON.";
    if(!id.equals(jsonField(body,"id")))return "Pack id does not match the registry.";
    if(!kind.equals(jsonField(body,"kind")))return "Pack kind does not match the registry.";
    String low=lower(body);
    for(String banned:new String[]{"\"password\"","\"secret\"","\"token\"","\"api_key\"","\"apikey\"","\"credential\"","\"script\"","\"command\"","\"exec\"","\"shell\"","\"code\""})
      if(low.contains(banned))return "Packs cannot carry secret or executable fields.";
    if("skill".equals(kind)||"agent".equals(kind)){String ins=jsonField(body,"instructions");if(ins==null||ins.isEmpty()||ins.length()>10_000)return "Skill/agent pack needs instructions up to 10 KB.";}
    else if("connector".equals(kind)){String ep=jsonField(body,"endpointTemplate");if(ep==null||!ep.startsWith("https://"))return "Connector endpoint must be https.";}
    else return "Not a declarative pack.";
    return null;
  }
  static boolean matchesHash(String content,String expected){
    try{
      byte[] d=MessageDigest.getInstance("SHA-256").digest(content.getBytes(StandardCharsets.UTF_8));
      StringBuilder b=new StringBuilder();for(byte x:d)b.append(String.format("%02x",x&255));
      return b.toString().equalsIgnoreCase(expected);
    }catch(java.security.NoSuchAlgorithmException e){return false;}
  }
}
