package com.coucou.workspace;

import org.json.*;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

/** Marketplace themes (CSS only). The page names an id; this class picks the URL and checksum from the registry, verifies, and stores. Mirrors windows/src-tauri/src/addons.rs. */
final class AddonsBridge {
  interface Reply {void send(String id,String value,String error);}
  private static final int LIMIT=200_000;
  private static final int FONT_LIMIT=700_000;
  private final File base;private final Reply reply;
  private final ExecutorService worker=Executors.newSingleThreadExecutor();
  private final AtomicInteger pending=new AtomicInteger();
  private volatile boolean closed;
  AddonsBridge(File base,Reply reply){this.base=base;this.reply=reply;}

  void request(String request,String operation,String json){
    if(closed||request==null||!request.matches("[0-9]{1,12}"))return;
    if(operation==null||json==null||json.length()>2_000){reply.send(request,"","Marketplace request is too large.");return;}
    if(pending.incrementAndGet()>4){pending.decrementAndGet();reply.send(request,"","The marketplace is busy. Try again.");return;}
    try{worker.execute(()->{
      try{if(!closed)reply.send(request,handle(operation,new JSONObject(json)),"");}
      catch(UserError e){reply.send(request,"",e.getMessage());}
      catch(Exception e){reply.send(request,"","The marketplace could not complete this action.");}
      finally{pending.decrementAndGet();}
    });}catch(RejectedExecutionException e){pending.decrementAndGet();reply.send(request,"","The marketplace is closing.");}
  }
  /** An error whose text is safe to show the user. */
  private static final class UserError extends Exception{UserError(String m){super(m);}}

  private String handle(String operation,JSONObject data)throws Exception{
    switch(operation){
      case "addons_registry":return entriesJson(registry());
      case "addons_install":return install(data.optString("id"));
      case "addons_list":return entriesJson(installed());
      case "addons_read":return readAddon(data.optString("id"));
      case "addons_remove":remove(data.optString("id"));return "{}";
      default:throw new UserError("Unknown marketplace action.");
    }
  }

  private static JSONObject trustedEntry(JSONObject o){
    String id=o.optString("id"),type=o.optString("type"),url=o.optString("downloadUrl"),sha=o.optString("sha256");
    if(!AddonRules.trusted(id,type,url,sha,o.optString("name"),o.optString("description"),o.optString("version"),o.optString("author"),o.optString("licence"),o.optString("licenceUrl"),o.optString("fontFamily")))return null;
    try{return new JSONObject().put("id",id).put("name",o.getString("name")).put("version",o.getString("version")).put("type",type).put("description",o.getString("description")).put("author",o.optString("author")).put("downloadUrl",url).put("sha256",sha).put("licence",o.optString("licence")).put("licenceUrl",o.optString("licenceUrl")).put("fontFamily",o.optString("fontFamily"));}
    catch(JSONException e){return null;}
  }
  private static String entriesJson(List<JSONObject> list){JSONArray a=new JSONArray();for(JSONObject o:list){JSONObject copy=new JSONObject();try{for(String k:new String[]{"id","name","version","type","description","author","downloadUrl","sha256","licence","licenceUrl","fontFamily"})copy.put(k,o.optString(k));}catch(JSONException ignored){continue;}a.put(copy);}return a.toString();}
  private List<JSONObject> registry()throws Exception{
    List<JSONObject> out=new ArrayList<>();
    JSONArray all;try{all=new JSONArray(fetch(AddonRules.REGISTRY));}catch(JSONException e){return out;}
    for(int i=0;i<all.length()&&out.size()<100;i++){JSONObject o=all.optJSONObject(i);JSONObject e=o==null?null:trustedEntry(o);if(e!=null)out.add(e);}
    return out;
  }
  private String install(String id)throws Exception{
    // The page names only an id; the URL and hash come from the registry, never from the page.
    JSONObject entry=null;for(JSONObject e:registry())if(e.getString("id").equals(id)){entry=e;break;}
    if(entry==null)throw new UserError("That add-on is not in the marketplace.");
    String kind=entry.getString("type");
    if(!AddonRules.installable(kind))throw new UserError("Plugins and companion apps are listed only; AnF does not install them.");
    String body=fetch(entry.getString("downloadUrl"),"font".equals(kind)?FONT_LIMIT:LIMIT);
    if(!AddonRules.matchesHash(body,entry.getString("sha256")))throw new UserError("The download does not match the marketplace checksum, so it was not installed.");
    boolean cssKind="theme".equals(kind)||"variety".equals(kind)||"font".equals(kind);
    String why=cssKind?AddonRules.checkCss(body,kind):AddonRules.checkPack(id,kind,body);
    if(why!=null)throw new UserError(why);
    File dir=cssKind?themeDir(id):packDir(id);
    if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException("Cannot create add-on folder");
    write(new File(dir,cssKind?"theme.css":"pack.json"),body);write(new File(dir,"manifest.json"),entry.toString());
    if(!readAddon(id).equals(body))throw new UserError("Installed add-on did not read back; not claimed installed.");
    return new JSONObject().put("id",id).put("name",entry.getString("name")).put("version",entry.getString("version"))
      .put("type",kind).put("sha256",entry.getString("sha256")).put("bytes",body.getBytes(StandardCharsets.UTF_8).length)
      .put("installedAtUnix",System.currentTimeMillis()/1000).toString();
  }
  private List<JSONObject> installed(){
    List<JSONObject> out=new ArrayList<>();
    for(File root:new File[]{base,packsRoot()}){
      File[] dirs=root.listFiles();if(dirs==null)continue;
      for(File d:dirs){try{JSONObject e=trustedEntry(new JSONObject(read(new File(d,"manifest.json"))));if(e!=null&&e.getString("id").equals(d.getName()))out.add(e);}catch(Exception ignored){}}
    }
    Collections.sort(out,(a,b)->a.optString("id").compareTo(b.optString("id")));return out;
  }
  private String readAddon(String id)throws Exception{
    if(!AddonRules.validId(id))throw new UserError("Invalid add-on id.");
    for(File[] pair:new File[][]{{themeDir(id),new File(themeDir(id),"theme.css")},{packDir(id),new File(packDir(id),"pack.json")}}){
      if(!pair[1].isFile())continue;
      JSONObject e;try{e=trustedEntry(new JSONObject(read(new File(pair[0],"manifest.json"))));}catch(Exception x){e=null;}
      if(e==null||!e.getString("id").equals(id))throw new UserError("Installed add-on manifest is not trusted.");
      String body=read(pair[1],"font".equals(e.optString("type"))?FONT_LIMIT:LIMIT);
      if(!AddonRules.matchesHash(body,e.getString("sha256")))throw new UserError("Installed add-on does not match its checksum; reinstall it.");
      String kind=e.getString("type");
      String why=("theme".equals(kind)||"variety".equals(kind)||"font".equals(kind))?AddonRules.checkCss(body,kind):AddonRules.checkPack(id,kind,body);
      if(why!=null)throw new UserError(why);
      return body;
    }
    throw new UserError("Add-on is not installed.");
  }
  private void remove(String id)throws Exception{
    if(!AddonRules.validId(id))throw new UserError("Invalid add-on id.");
    for(File dir:new File[]{themeDir(id),packDir(id)})deleteTree(dir);
  }
  private static void deleteTree(File f)throws IOException{
    File[] kids=f.listFiles();if(kids!=null)for(File k:kids)deleteTree(k);
    if(f.exists()&&!f.delete())throw new IOException("Cannot remove add-on");
  }
  private File packsRoot(){return new File(base.getParentFile(),"packs");}
  private File packDir(String id)throws UserError{if(!AddonRules.validId(id))throw new UserError("Invalid add-on id.");return new File(packsRoot(),id);}
  private File themeDir(String id)throws UserError{if(!AddonRules.validId(id))throw new UserError("Invalid theme id.");return new File(base,id);}

  private static void write(File file,String text)throws IOException{File tmp=new File(file.getPath()+".tmp");try(FileOutputStream out=new FileOutputStream(tmp)){out.write(text.getBytes(StandardCharsets.UTF_8));out.getFD().sync();}if(!tmp.renameTo(file)){tmp.delete();throw new IOException("Cannot save theme");}}
  private static String read(File file)throws IOException{return read(file,LIMIT);}
  private static String read(File file,int limit)throws IOException{
    if(file.length()>limit)throw new IOException("Too large");
    try(InputStream in=new FileInputStream(file)){return utf8(readBytes(in,limit));}
  }
  private static byte[] readBytes(InputStream in,int limit)throws IOException{ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[8192];int n;while((n=in.read(buf))>0){if(out.size()+n>limit)throw new IOException("Too large");out.write(buf,0,n);}return out.toByteArray();}
  private static String utf8(byte[] bytes)throws IOException{try{return StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString();}catch(CharacterCodingException e){throw new IOException("Not text");}}

  /** HTTPS GET with no redirects, a timeout and a size cap. Only URLs from AddonRules are ever passed in. */
  private static String fetch(String url)throws Exception{return fetch(url,LIMIT);}
  private static String fetch(String url,int limit)throws Exception{
    if(!url.equals(AddonRules.REGISTRY)&&!url.startsWith(AddonRules.PREFIX))throw new UserError("The marketplace address is not trusted.");
    HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
    c.setInstanceFollowRedirects(false);c.setConnectTimeout(20_000);c.setReadTimeout(20_000);c.setRequestProperty("User-Agent","AnF marketplace");
    try{
      int code;try{code=c.getResponseCode();}catch(IOException e){throw new UserError("The marketplace could not be reached.");}
      if(code<200||code>299)throw new UserError("The marketplace is unavailable.");
      try(InputStream in=c.getInputStream()){return utf8(readBytes(in,limit));}
      catch(IOException e){throw new UserError("The download failed or exceeded its size limit.");}
    }finally{c.disconnect();}
  }
  void close(){closed=true;worker.shutdown();}
}
