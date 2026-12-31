//! Marketplace: themes/varieties/fonts (CSS only; fonts embed WOFF2 as data: URIs) and declarative skill/connector/agent packs
//! (JSON data, never code). Plugins/companion apps are listed but not installable.
//! Only the registry below is contacted, and only when the user presses Browse or Install.
use serde::{Deserialize,Serialize};
use std::path::{Path,PathBuf};
const REGISTRY:&str="https://raw.githubusercontent.com/mwalikokelvo/AnF/main/marketplace/registry.json";
const PREFIX:&str="https://raw.githubusercontent.com/mwalikokelvo/AnF/main/marketplace/";
#[derive(Clone,Debug,Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
pub struct Entry{pub id:String,pub name:String,pub version:String,#[serde(rename="type")]pub kind:String,pub description:String,#[serde(default)]pub author:String,pub download_url:String,pub sha256:String,#[serde(default,skip_serializing_if="String::is_empty")]pub licence:String,#[serde(default,skip_serializing_if="String::is_empty")]pub licence_url:String,#[serde(default,skip_serializing_if="String::is_empty")]pub font_family:String}
pub fn valid_id(id:&str)->bool{let b=id.as_bytes();!b.is_empty()&&b.len()<=64&&b[0].is_ascii_alphanumeric()&&b.iter().all(|c|c.is_ascii_lowercase()||c.is_ascii_digit()||*c==b'-')}
fn check_entry(e:&Entry)->Result<(),String>{
    if !valid_id(&e.id){return Err("Invalid add-on id.".into());}
    if !matches!(e.kind.as_str(),"theme"|"variety"|"font"|"skill"|"connector"|"agent"|"plugin"|"companion-app"){return Err("Unknown add-on type.".into());}
    let tail=e.download_url.strip_prefix(PREFIX).unwrap_or("");
    if tail.is_empty()||tail.contains("..")||tail.contains(['?','#','\\','@'])||e.sha256.len()!=64||!e.sha256.bytes().all(|c|c.is_ascii_hexdigit()){return Err("Add-on entry is not trusted.".into());}
    if e.name.len()>80||e.description.len()>400||e.version.len()>20||e.author.len()>80{return Err("Add-on text is too long.".into());}
    if e.licence.len()>40||e.font_family.len()>60||!e.font_family.bytes().all(|c|c.is_ascii_alphanumeric()||c==b' '||c==b'-'){return Err("Add-on licence text is not trusted.".into());}
    if !e.licence_url.is_empty(){let tail=e.licence_url.strip_prefix(PREFIX).unwrap_or("");if tail.is_empty()||tail.contains("..")||tail.contains(['?','#','\\','@']){return Err("Add-on licence address is not trusted.".into());}}
    if e.kind=="font"&&(e.licence.is_empty()||e.licence_url.is_empty()||e.font_family.is_empty()){return Err("A font must name its licence and family.".into());}
    Ok(())
}
/// Remove `/* ... */` comments (an unterminated comment runs to the end, as browsers read it).
fn strip_css_comments(css:&str)->String{
    let mut out=String::with_capacity(css.len());let mut rest=css;
    while let Some(i)=rest.find("/*"){out.push_str(&rest[..i]);match rest[i+2..].find("*/"){Some(j)=>{rest=&rest[i+2+j+2..];}None=>return out}}
    out.push_str(rest);out
}
/// A theme may restyle AnF but not load anything: no @import, @font-face, image-set()/src()/image()/cross-fade(),
/// no backslash escapes (they can spell any of those), and no url() except data:.
/// Fonts are the one exception, and only as kind "font": @font-face blocks whose every
/// url() is an embedded data:font/woff2;base64 payload (self-hosted, no CDN, no tracking),
/// at most 4 faces, under a larger cap. A theme/variety still cannot use @font-face at all.
#[cfg(test)]
pub fn check_css(css:&str)->Result<(),String>{check_css_kind(css,"theme")}
pub fn css_cap(kind:&str)->usize{if kind=="font"{700_000}else{200_000}}
pub fn check_css_kind(css:&str,kind:&str)->Result<(),String>{
    let cap=css_cap(kind);
    if css.len()>cap{return Err(format!("Add-on CSS is larger than {} KB.",cap/1000));}
    let low=strip_css_comments(css).to_ascii_lowercase();
    if low.contains('\\'){return Err("Themes cannot use backslash escapes.".into());}
    if low.contains("@import"){return Err("Themes cannot use @import.".into());}
    for banned in["image-set","src(","image(","cross-fade("]{if low.contains(banned){return Err(format!("Themes cannot use {banned}."));}}
    if kind!="font"{
        if low.contains("@font-face"){return Err("Themes cannot use @font-face.".into());}
        for part in low.split("url(").skip(1){if !part.trim_start().trim_start_matches(['"','\'']).starts_with("data:"){return Err("Themes can only use url(data:…).".into());}}
        return Ok(());
    }
    // Font: every url() in the file must be exactly url(data:font/woff2;base64,<base64>)
    // (unquoted, so nothing can hide in quoting), and each must sit inside an @font-face block.
    let faces=low.matches("@font-face").count();
    if faces==0||faces>4{return Err("A font needs 1 to 4 @font-face blocks.".into());}
    let mut urls=0;
    for part in low.split("url(").skip(1){
        urls+=1;
        let Some(end)=part.find(')') else{return Err("Font url() is not closed.".into());};
        let inner=&part[..end];
        let Some(payload)=inner.strip_prefix("data:font/woff2;base64,") else{return Err("Fonts can only embed url(data:font/woff2;base64,…).".into());};
        if payload.is_empty()||!payload.bytes().all(|c|c.is_ascii_alphanumeric()||c==b'+'||c==b'/'||c==b'='){return Err("Font payload is not base64.".into());}
    }
    if urls!=faces{return Err("Every font @font-face needs exactly one embedded WOFF2.".into());}
    // Each @font-face block must be a plain block holding one of those urls; no local() sources.
    if low.contains("local("){return Err("Fonts cannot use local().".into());}
    for block in low.split("@font-face").skip(1){
        let block=block.trim_start();
        let Some(open)=block.strip_prefix('{') else{return Err("Font @font-face block is malformed.".into());};
        let Some(close)=open.find('}') else{return Err("Font @font-face block is not closed.".into());};
        if !open[..close].contains("url(data:font/woff2;base64,"){return Err("Font @font-face must embed its WOFF2.".into());}
    }
    Ok(())
}

#[derive(Clone,Debug,Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
pub struct Receipt{pub id:String,pub name:String,pub version:String,#[serde(rename="type")]pub kind:String,pub sha256:String,pub bytes:usize,pub installed_at_unix:u64}
pub fn installable(kind:&str)->bool{matches!(kind,"theme"|"variety"|"font"|"skill"|"connector"|"agent")}
/// Declarative packs are data, never code: id/kind must match the registry entry,
/// no secret-shaped or executable fields, connector endpoints https-only.
pub fn check_pack(e:&Entry,body:&str)->Result<(),String>{
    if body.len()>200_000{return Err("Pack is larger than 200 KB.".into());}
    let v:serde_json::Value=serde_json::from_str(body).map_err(|_|"Pack is not valid JSON.".to_string())?;
    let o=v.as_object().ok_or("Pack must be a JSON object.")?;
    if o.get("id").and_then(|x|x.as_str())!=Some(e.id.as_str()){return Err("Pack id does not match the registry.".into());}
    if o.get("kind").and_then(|x|x.as_str())!=Some(e.kind.as_str()){return Err("Pack kind does not match the registry.".into());}
    fn scan(v:&serde_json::Value)->Result<(),String>{
        match v{serde_json::Value::Object(m)=>{for(k,val) in m{let lk=k.to_ascii_lowercase();
            if ["password","secret","token","api_key","apikey","credential","script","command","exec","shell","code"].iter().any(|b|lk.contains(b)){return Err(format!("Packs cannot carry a {k} field."));}
            scan(val)?;}Ok(())}
        serde_json::Value::Array(a)=>{for x in a{scan(x)?;}Ok(())}
        serde_json::Value::String(t)=>{if t.len()>20_000{Err("Pack text is too long.".into())}else{Ok(())}}
        _=>Ok(())}}
    scan(&v)?;
    match e.kind.as_str(){
        "skill"|"agent"=>{let t=o.get("instructions").and_then(|x|x.as_str()).unwrap_or("");if t.is_empty()||t.len()>10_000{return Err("Skill/agent pack needs instructions up to 10 KB.".into());}}
        "connector"=>{let t=o.get("endpointTemplate").and_then(|x|x.as_str()).unwrap_or("");if !t.starts_with("https://"){return Err("Connector endpoint must be https.".into());}}
        _=>return Err("Not a declarative pack.".into())}
    Ok(())
}
fn write_atomic(path:&Path,body:&str)->Result<(),String>{
    let tmp=path.with_extension("tmp");
    std::fs::write(&tmp,body).map_err(|x|x.to_string())?;
    std::fs::rename(&tmp,path).map_err(|x|x.to_string())
}
fn theme_dir(base:&Path,id:&str)->Result<PathBuf,String>{if !valid_id(id){return Err("Invalid theme id.".into());}Ok(base.join("addons").join("themes").join(id))}
pub fn save_theme(base:&Path,e:&Entry,css:&str)->Result<(),String>{
    check_entry(e)?;check_css_kind(css,&e.kind)?;
    let dir=theme_dir(base,&e.id)?;std::fs::create_dir_all(&dir).map_err(|x|x.to_string())?;
    write_atomic(&dir.join("theme.css"),css)?;
    write_atomic(&dir.join("manifest.json"),&serde_json::to_string(e).map_err(|x|x.to_string())?)
}
pub fn read_theme(base:&Path,id:&str)->Result<String,String>{
    // Themes/varieties live under themes/, declarative packs under packs/.
    for(sub,file)in[("themes","theme.css"),("packs","pack.json")]{
        let dir=base.join("addons").join(sub).join(id);
        if let Ok(body)=std::fs::read_to_string(dir.join(file)){
            if let Ok(m)=std::fs::read_to_string(dir.join("manifest.json")){
                if let Ok(e)=serde_json::from_str::<Entry>(&m){
                    if e.id!=id||check_entry(&e).is_err(){return Err("Installed add-on manifest is not trusted.".into());}
                    if !matches_hash(&body,&e.sha256){return Err("Installed add-on does not match its checksum; reinstall it.".into());}
                    if sub=="themes"{check_css_kind(&body,&e.kind)?;}else{check_pack(&e,&body)?;}
                    return Ok(body);
                }
            }
            return Err("Installed add-on manifest is missing.".into());
        }
    }
    Err("Add-on is not installed.".into())
}
pub fn save_pack(base:&Path,e:&Entry,body:&str)->Result<(),String>{
    check_entry(e)?;check_pack(e,body)?;
    if !valid_id(&e.id){return Err("Invalid add-on id.".into());}
    let dir=base.join("addons").join("packs").join(&e.id);
    std::fs::create_dir_all(&dir).map_err(|x|x.to_string())?;
    write_atomic(&dir.join("pack.json"),body)?;
    write_atomic(&dir.join("manifest.json"),&serde_json::to_string(e).map_err(|x|x.to_string())?)
}
pub fn list(base:&Path)->Vec<Entry>{
    let mut out=Vec::new();
    for sub in["themes","packs"]{
        if let Ok(rows)=std::fs::read_dir(base.join("addons").join(sub)){
            for r in rows.flatten(){
                if let Ok(e)=serde_json::from_str::<Entry>(&std::fs::read_to_string(r.path().join("manifest.json")).unwrap_or_default()){
                    if check_entry(&e).is_ok()&&r.file_name().to_string_lossy()==e.id{out.push(e);}
                }
            }
        }
    }
    out.sort_by(|a,b|a.id.cmp(&b.id));out.dedup_by(|a,b|a.id==b.id);out
}
pub fn remove(base:&Path,id:&str)->Result<(),String>{if !valid_id(id){return Err("Invalid add-on id.".into());}for sub in["themes","packs"]{let dir=base.join("addons").join(sub).join(id);if dir.exists(){std::fs::remove_dir_all(dir).map_err(|e|e.to_string())?;}}Ok(())}
async fn fetch(url:&str,max:usize)->Result<String,String>{
    let client=reqwest::Client::builder().timeout(std::time::Duration::from_secs(20)).redirect(reqwest::redirect::Policy::none()).build().map_err(|e|e.to_string())?;
    let mut response=client.get(url).header("User-Agent","AnF marketplace").send().await.map_err(|_|"The marketplace could not be reached.")?;
    if !response.status().is_success(){return Err("The marketplace is unavailable.".into());}
    let mut bytes=Vec::new();while let Some(chunk)=response.chunk().await.map_err(|_|"The download stopped.")?{if bytes.len()+chunk.len()>max{return Err("The download exceeded its size limit.".into());}bytes.extend_from_slice(&chunk);}
    String::from_utf8(bytes).map_err(|_|"The download was not text.".into())
}
pub fn parse_registry(body:&str)->Vec<Entry>{serde_json::from_str::<Vec<Entry>>(body).unwrap_or_default().into_iter().filter(|e|check_entry(e).is_ok()).take(100).collect()}
fn matches_hash(content:&str,expected:&str)->bool{crate::hashing::sha256_hex(content).eq_ignore_ascii_case(expected)}
#[tauri::command]pub async fn addons_registry()->Result<Vec<Entry>,String>{Ok(parse_registry(&fetch(REGISTRY,200_000).await?))}
#[tauri::command]pub async fn addons_install(id:String)->Result<Receipt,String>{
    // The page names only an id; the URL and hash come from the registry, never from the page.
    let entry=parse_registry(&fetch(REGISTRY,200_000).await?).into_iter().find(|e|e.id==id).ok_or("That add-on is not in the marketplace.")?;
    if !installable(&entry.kind){return Err("Plugins and companion apps are listed only; AnF does not install them.".into());}
    let body=fetch(&entry.download_url,css_cap(&entry.kind)).await?;
    if !matches_hash(&body,&entry.sha256){return Err("The download does not match the marketplace checksum, so it was not installed.".into());}
    let base=crate::settings::local_dir();
    if matches!(entry.kind.as_str(),"theme"|"variety"|"font"){save_theme(&base,&entry,&body)?;}else{save_pack(&base,&entry,&body)?;}
    // Read back through the checksum-verifying path before claiming installed.
    let back=read_theme(&base,&entry.id)?;
    if back!=body{return Err("Installed add-on did not read back; not claimed installed.".into());}
    Ok(Receipt{id:entry.id.clone(),name:entry.name.clone(),version:entry.version.clone(),kind:entry.kind.clone(),sha256:entry.sha256.clone(),bytes:body.len(),installed_at_unix:std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d|d.as_secs()).unwrap_or(0)})
}
#[tauri::command]pub fn addons_list()->Vec<Entry>{list(&crate::settings::local_dir())}
#[tauri::command]pub fn addons_read(id:String)->Result<String,String>{read_theme(&crate::settings::local_dir(),&id)}
#[tauri::command]pub fn addons_remove(id:String)->Result<(),String>{remove(&crate::settings::local_dir(),&id)}
#[cfg(test)]mod tests{
    use super::*;
    fn entry(id:&str,url:&str)->Entry{Entry{id:id.into(),name:"T".into(),version:"1".into(),kind:"theme".into(),description:"d".into(),author:String::new(),download_url:url.into(),sha256:"0".repeat(64),licence:String::new(),licence_url:String::new(),font_family:String::new()}}
    fn good(id:&str)->Entry{entry(id,&format!("{PREFIX}{id}/theme.css"))}
    fn temp(name:&str)->PathBuf{let p=std::env::temp_dir().join(format!("anf-addons-{name}-{}",std::process::id()));let _=std::fs::remove_dir_all(&p);p}
    #[test]fn ids_cannot_escape_the_addons_folder(){for bad in["","..","../x","a/b","a\\b","A","-a","a.b",&"a".repeat(65)]{assert!(!valid_id(bad),"{bad}");}assert!(valid_id("catppuccin-mocha"));assert!(read_theme(Path::new("/nonexistent"),"../etc").is_err());assert!(remove(Path::new("/nonexistent"),"..").is_err());}
    #[test]fn only_registry_urls_are_trusted(){assert!(check_entry(&good("a")).is_ok());for url in["https://evil.example/a.css","http://raw.githubusercontent.com/mwalikokelvo/AnF/main/marketplace/a.css",&format!("{PREFIX}../../x.css"),&format!("{PREFIX}a.css?x=1"),PREFIX,"https://raw.githubusercontent.com/mwalikokelvo/AnF/main/marketplace@evil/a.css"]{assert!(check_entry(&entry("a",url)).is_err(),"{url}");}let mut e=good("a");e.sha256="zz".into();assert!(check_entry(&e).is_err());}
    #[test]fn css_cannot_load_anything(){assert!(check_css("#workspace-root{--bg:#000}").is_ok());assert!(check_css("a{background:url(data:image/png;base64,AAAA)}").is_ok());for bad in["@import 'x.css';","@IMPORT url(x)","a{background:url(https://evil.example/p.png)}","a{background:URL( 'http://x' )}","a{b:url(x)}"]{assert!(check_css(bad).is_err(),"{bad}");}assert!(check_css(&"a".repeat(200_001)).is_err());}
    #[test]fn css_blocks_indirect_loads_and_escapes(){
        for bad in["a{background:image-set('x.png' 1x)}","a{background:-webkit-image-set(url(data:a) 1x)}","A{B:IMAGE-SET(\"x\" 1x)}","a{b:src('x')}","a{b:SRC( x )}","a{background:image('x.png')}","a{background:cross-fade(url(data:a),url(data:b),50%)}","@font-face{font-family:x}","@FONT-FACE{src:local(x)}","@/**/import 'x';","@import/**/'x';","a{background:u\\72l(https://evil.example/p.png)}","a{background:\\75rl(x)}","a{content:\"\\41\"}","a{background:ur/**/l(https://evil.example/p.png)}"]{assert!(check_css(bad).is_err(),"{bad}");}
        // Comments are stripped before checking, so a banned word hidden only inside a comment is harmless and a comment cannot hide one outside.
        assert!(check_css("/* image-set( @import \\ */ a{color:red}").is_ok());
        assert!(check_css("a{color:red} /* unterminated image-set(").is_ok());
        assert!(check_css("a{background:image-set(x) /* ok */}").is_err());
    }
    #[test]fn registry_drops_bad_entries_and_garbage(){let mut bad=good("b");bad.download_url="https://evil.example/x".into();let json=serde_json::to_string(&vec![good("a"),bad]).unwrap();let got=parse_registry(&json);assert_eq!(got.len(),1);assert_eq!(got[0].id,"a");assert!(parse_registry("not json").is_empty());}
    #[test]fn checksum_must_match(){let css="#workspace-root{--bg:#111}";let hash=crate::hashing::sha256_hex(css);assert!(matches_hash(css,&hash));assert!(matches_hash(css,&hash.to_uppercase()));assert!(!matches_hash("#workspace-root{--bg:#222}",&hash));}
    #[test]fn save_read_list_remove_round_trip(){let base=temp("rt");let mut e=good("night");e.sha256=crate::hashing::sha256_hex("#workspace-root{--bg:#000}");save_theme(&base,&e,"#workspace-root{--bg:#000}").unwrap();assert_eq!(read_theme(&base,"night").unwrap(),"#workspace-root{--bg:#000}");assert_eq!(list(&base).len(),1);assert!(save_theme(&base,&good("bad"),"@import 'x';").is_err());assert!(!base.join("addons/themes/bad").exists());std::fs::write(base.join("addons/themes/night/theme.css"),"a{b:url(https://x)}").unwrap();assert!(read_theme(&base,"night").is_err(),"tampered file is refused");remove(&base,"night").unwrap();assert!(list(&base).is_empty());let _=std::fs::remove_dir_all(&base);}
    #[test]fn published_registry_matches_its_files(){
        let root=Path::new(env!("CARGO_MANIFEST_DIR")).join("../../marketplace");
        let entries=parse_registry(&std::fs::read_to_string(root.join("registry.json")).unwrap());
        assert!(!entries.is_empty(),"the published registry must parse");
        for e in entries{let file=std::fs::read_to_string(root.join(e.download_url.strip_prefix(PREFIX).unwrap())).unwrap();assert!(matches_hash(&file,&e.sha256),"{} checksum is stale: update marketplace/registry.json",e.id);if matches!(e.kind.as_str(),"theme"|"variety"|"font"){check_css_kind(&file,&e.kind).unwrap();}else if installable(&e.kind){check_pack(&e,&file).unwrap();}}
    }

    #[test]fn fonts_embed_woff2_only(){
        let good="@font-face{font-family:\"Inter\";src:url(data:font/woff2;base64,d09GMg==) format(\"woff2\");font-weight:400}html{font-family:\"Inter\",sans-serif}";
        assert!(check_css_kind(good,"font").is_ok());
        assert!(check_css(good).is_err(),"a theme still cannot smuggle @font-face");
        for bad in["@font-face{src:url(https://evil.example/f.woff2)}","@font-face{src:url(data:font/woff;base64,AAAA)}","@font-face{src:url(data:image/png;base64,AAAA)}","@font-face{src:local(Inter)}","@font-face{src:url(\"data:font/woff2;base64,AAAA\")}","@font-face{src:url(data:font/woff2;base64,AAA!)}","@font-face{font-family:x}","html{background:url(data:font/woff2;base64,AAAA)}","@import 'x';@font-face{src:url(data:font/woff2;base64,AAAA)}","@font-face{src:url(data:font/woff2;base64,AAAA)}a{b:url(https://evil.example/p.png)}"]{assert!(check_css_kind(bad,"font").is_err(),"{bad}");}
        assert!(check_css_kind(&"a".repeat(700_001),"font").is_err());
        assert!(check_css_kind(&format!("@font-face{{src:url(data:font/woff2;base64,{})}}","A".repeat(300_000)),"font").is_ok(),"font cap is larger than theme cap");
        let mut e=good_entry_font();assert!(check_entry(&e).is_ok());e.licence_url="https://evil.example/OFL.txt".into();assert!(check_entry(&e).is_err());
        let mut e=good_entry_font();e.licence.clear();assert!(check_entry(&e).is_err(),"font without licence refused");
    }
    fn good_entry_font()->Entry{let mut e=good("font-inter");e.kind="font".into();e.licence="OFL-1.1".into();e.licence_url=format!("{PREFIX}font-inter/OFL.txt");e.font_family="Inter".into();e}
    #[test]fn packs_are_data_never_code(){
        let mut e=good("skill-x");e.kind="skill".into();e.download_url=format!("{PREFIX}skill-x/pack.json");
        assert!(check_pack(&e,r#"{"kind":"skill","id":"skill-x","instructions":"recall first"}"#).is_ok());
        for bad in[r#"{"kind":"skill","id":"other","instructions":"x"}"#,r#"{"kind":"agent","id":"skill-x","instructions":"x"}"#,r#"{"kind":"skill","id":"skill-x","instructions":"x","api_key":"no"}"#,r#"{"kind":"skill","id":"skill-x","instructions":"x","script":"rm"}"#,r#"{"kind":"skill","id":"skill-x"}"#,"not json"]{assert!(check_pack(&e,bad).is_err(),"{bad}");}
        let mut c=good("conn-x");c.kind="connector".into();c.download_url=format!("{PREFIX}conn-x/pack.json");
        assert!(check_pack(&c,r#"{"kind":"connector","id":"conn-x","endpointTemplate":"https://example.com/feed"}"#).is_ok());
        assert!(check_pack(&c,r#"{"kind":"connector","id":"conn-x","endpointTemplate":"http://example.com/feed"}"#).is_err());
    }
    #[test]fn pack_save_read_list_remove_and_tamper_refused(){
        let base=temp("pack");let mut e=good("skill-x");e.kind="skill".into();e.download_url=format!("{PREFIX}skill-x/pack.json");
        let body=r#"{"kind":"skill","id":"skill-x","instructions":"recall first"}"#;e.sha256=crate::hashing::sha256_hex(body);
        save_pack(&base,&e,body).unwrap();assert_eq!(read_theme(&base,"skill-x").unwrap(),body);assert_eq!(list(&base).len(),1);
        std::fs::write(base.join("addons/packs/skill-x/pack.json"),r#"{"kind":"skill","id":"skill-x","instructions":"tampered"}"#).unwrap();
        assert!(read_theme(&base,"skill-x").is_err(),"checksum re-verified on read");
        remove(&base,"skill-x").unwrap();assert!(list(&base).is_empty());let _=std::fs::remove_dir_all(&base);
    }
}
