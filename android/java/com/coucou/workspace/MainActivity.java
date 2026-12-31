package com.coucou.workspace;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import android.speech.tts.TextToSpeech;
import android.view.View;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Local assets only. External AI accounts always open in the user's browser. */
public class MainActivity extends Activity {
  private WebView web;
  private VaultRepository vault;
  private MediaBridge media;
  private AddonsBridge addons;
  private PhoneBrain brain;
  // The JS bridge is injected into every frame, including the allowed
  // YouTube embed. Mutating phone-brain calls therefore need this
  // per-activity token, delivered only to the local main frame in
  // onPageFinished; a cross-origin subframe cannot read it.
  private final String brainToken=java.util.UUID.randomUUID().toString();
  private boolean brainTokenOk(String token){return token!=null&&java.security.MessageDigest.isEqual(token.getBytes(StandardCharsets.UTF_8),brainToken.getBytes(StandardCharsets.UTF_8));}
  private void brainResult(String id,String json,String error){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.anfBrainResult && window.anfBrainResult("+JSONObject.quote(id)+","+JSONObject.quote(json)+","+JSONObject.quote(error)+")",null);});}
  private void brainProgress(String id,String json){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.anfBrainProgress && window.anfBrainProgress("+JSONObject.quote(id)+","+JSONObject.quote(json)+")",null);});}
  private void brainToken(String id,String text){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.anfBrainToken && window.anfBrainToken("+JSONObject.quote(id)+","+JSONObject.quote(text)+")",null);});}
  private void updateDownloadResult(String id,String error){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.anfUpdateDownloadResult && window.anfUpdateDownloadResult("+JSONObject.quote(id)+","+JSONObject.quote(error)+")",null);});}
  private void updateProgress(String phase,long done,long total){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.anfUpdateProgress && window.anfUpdateProgress("+JSONObject.quote(phase)+","+done+","+total+")",null);});}
  private void addonResult(String id,String value,String error){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.anfAddonResult && window.anfAddonResult("+JSONObject.quote(id)+","+JSONObject.quote(value)+","+JSONObject.quote(error)+")",null);});}
  private void mediaResult(String id,String value,String error){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.coucouMediaResult && window.coucouMediaResult("+JSONObject.quote(id)+","+JSONObject.quote(value)+","+JSONObject.quote(error)+")",null);});}
  private final java.util.concurrent.ExecutorService vaultWorker=java.util.concurrent.Executors.newSingleThreadExecutor();
  private final java.util.concurrent.atomic.AtomicInteger vaultPending=new java.util.concurrent.atomic.AtomicInteger();
  private void vaultResult(String id,String value,String error){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.vaultResult && window.vaultResult("+JSONObject.quote(id)+","+JSONObject.quote(value)+","+JSONObject.quote(error)+")",null);});}

  private ValueCallback<Uri[]> picker;
  private byte[] exportBytes;
  private TextToSpeech speech;
  private boolean speechReady;
  private float speechPitch=1f;
  private boolean closing;
  private boolean quickReady;
  private Intent pendingCapture;
  private boolean screenConsentPending;
  private boolean screenStartAfterNotificationPermission;
  private final java.util.concurrent.atomic.AtomicBoolean linking=new java.util.concurrent.atomic.AtomicBoolean(false);
  private final java.util.concurrent.atomic.AtomicBoolean checkingUpdate=new java.util.concurrent.atomic.AtomicBoolean(false);
  private final String origin="https://coucou.local/";
  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0);
    web=new WebView(this);setContentView(web);
    media=new MediaBridge(this,this::mediaResult);
    addons=new AddonsBridge(new java.io.File(getFilesDir(),"addons/themes"),this::addonResult);
    brain=new PhoneBrain(this,new PhoneBrain.Events(){
      public void result(String id,String json,String error){brainResult(id,json,error);}
      public void progress(String id,String json){brainProgress(id,json);}
      public void token(String id,String text){brainToken(id,text);}
      public void stopSpeech(){runOnUiThread(()->{if(speech!=null)speech.stop();});}
    });
    web.setOnApplyWindowInsetsListener((v,insets)->{
      if(android.os.Build.VERSION.SDK_INT>=30){android.graphics.Insets bars=insets.getInsets(android.view.WindowInsets.Type.systemBars());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);boolean shown=insets.isVisible(android.view.WindowInsets.Type.ime());web.evaluateJavascript("window.nativeKeyboard && window.nativeKeyboard("+shown+")",null);}
      else v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;
    });
    WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    ScreenCaptureService.stateListener=()->runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.anfScreenCaptureEvent && window.anfScreenCaptureEvent("+JSONObject.quote(ScreenCaptureService.statusJson())+")",null);});
    web.addJavascriptInterface(new LocalActions(),"AnFAndroid");
    web.setWebViewClient(new WebViewClient(){
      @Override public void onPageFinished(WebView w,String url){if(url!=null&&url.startsWith(origin))w.evaluateJavascript("window.__anfBrainToken="+JSONObject.quote(brainToken),null);}
      @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return !r.isForMainFrame()||!isLocalOrigin(r.getUrl());}
      @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
        Uri u=r.getUrl();
        // Music catalogue/stream sources the hub actually queries. Everything
        // else external stays blocked; local assets are served below.
        if(!isLocalOrigin(u)){
          // The privileged bridge is for local documents only. The catalogue
          // exception is for resource fetches, never top-level navigation.
          if(r.isForMainFrame())return blocked();
          if("https".equals(u.getScheme())&&u.getUserInfo()==null&&(u.getPort()==-1||u.getPort()==443)&&allowedMusicHost(u.getHost())&&("GET".equals(r.getMethod())||"HEAD".equals(r.getMethod())))return null;
          return blocked();
        }
        String path=u.getPath();if(path==null||path.contains("..")||path.contains("\\"))return blocked();
        if(path.startsWith("/podcast-file/")){String name=path.substring("/podcast-file/".length());if(!name.matches("[0-9]{1,16}\\.mp3"))return blocked();java.io.File file=new java.io.File(new java.io.File(getCacheDir(),"podcasts"),name);if(!file.isFile())return blocked();try{return new WebResourceResponse("audio/mpeg","",new java.io.FileInputStream(file));}catch(IOException e){return blocked();}}
        if(path.equals("/"))path="/index.html";
        String mime=path.endsWith(".js")||path.endsWith(".mjs")?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".wasm")?"application/wasm":path.endsWith(".woff2")?"font/woff2":path.endsWith(".html")?"text/html":path.endsWith(".ogg")?"audio/ogg":"application/octet-stream";
        try{
          if(path.endsWith(".ogg")){
            // Bundled chant audio: real mime + Range so WebView can seek
            // and report duration instead of octet-stream guesses.
            byte[] data;try(InputStream in=getAssets().open("web"+path)){ByteArrayOutputStream buf=new ByteArrayOutputStream();byte[] chunk=new byte[65536];int n;while((n=in.read(chunk))>=0)buf.write(chunk,0,n);data=buf.toByteArray();}
            Map<String,String> headers=new HashMap<>();headers.put("Accept-Ranges","bytes");
            String range=r.getRequestHeaders().get("Range");
            if(range==null)range=r.getRequestHeaders().get("range");
            if(range!=null&&range.startsWith("bytes=")&&!range.contains(",")){
              // Single range only; suffix (bytes=-500), open-ended and
              // oversized ends clamp. Anything unparsable falls through
              // to a full 200 instead of blocking playback.
              try{
                String[] parts=range.substring(6).split("-",2);
                long start,end;
                if(parts[0].isEmpty()){
                  long suffix=Long.parseLong(parts[1]);
                  start=Math.max(0,data.length-suffix);end=data.length-1;
                }else{
                  start=Long.parseLong(parts[0]);
                  end=parts.length>1&&!parts[1].isEmpty()?Long.parseLong(parts[1]):data.length-1;
                }
                if(start>=data.length){
                  headers.put("Content-Range","bytes */"+data.length);
                  return new WebResourceResponse(mime,"",416,"Range Not Satisfiable",headers,new ByteArrayInputStream(new byte[0]));
                }
                if(start<0)start=0;
                end=Math.min(end,data.length-1);
                if(end>=start){
                  headers.put("Content-Range","bytes "+start+"-"+end+"/"+data.length);
                  headers.put("Content-Length",String.valueOf(end-start+1));
                  return new WebResourceResponse(mime,"",206,"Partial Content",headers,new ByteArrayInputStream(data,(int)start,(int)(end-start+1)));
                }
              }catch(NumberFormatException ignored){/* full 200 below */}
            }
            headers.put("Content-Length",String.valueOf(data.length));
            return new WebResourceResponse(mime,"",200,"OK",headers,new ByteArrayInputStream(data));
          }
          return new WebResourceResponse(mime,"UTF-8",getAssets().open("web"+path));
        }catch(Exception e){return blocked();}
      }
    });
    web.setWebChromeClient(new WebChromeClient(){
      @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
        if(picker!=null)picker.onReceiveValue(null);picker=cb;
        try {Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);startActivityForResult(i,1);}catch(Exception e){picker.onReceiveValue(null);picker=null;notice("No document picker is available.");}return true;
      }
    });
    speech=new TextToSpeech(this,status->{speechReady=status==TextToSpeech.SUCCESS;});
    speech.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener(){
      public void onStart(String id){}
      public void onDone(String id){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.coucouSpeechDone && window.coucouSpeechDone("+JSONObject.quote(id)+")",null);});}
      public void onError(String id){speechError(id);}
    });
    pendingCapture=getIntent();
    web.loadUrl(origin);
  }
  @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);pendingCapture=intent;deliverCapture();}
  @Override protected void onResume(){super.onResume();
    // Returning from Settings (exact alarm, notifications, full-screen) or
    // from a force-stop is a repair point: re-register a future wake alarm
    // whose registration was deleted, ring a recent missed one, and let the
    // wake cards re-read honest status instead of showing stale permissions.
    try{WakeScheduler.ensureNotificationChannel(this);WakeScheduler.reschedulePersisted(this,"resume");}catch(RuntimeException ignored){}
    if(web!=null&&!closing)web.evaluateJavascript("window.dispatchEvent(new Event('anf-wake-refresh'))",null);
  }
  @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] grantResults){
    super.onRequestPermissionsResult(requestCode,permissions,grantResults);
    if(requestCode==7108&&web!=null&&!closing)web.evaluateJavascript("window.dispatchEvent(new Event('anf-wake-refresh'))",null);
    if(requestCode==8&&screenStartAfterNotificationPermission){screenStartAfterNotificationPermission=false;if(grantResults.length>0&&grantResults[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)launchScreenConsent();else{notice("Notifications are off, so the always-visible capture indicator and Stop cannot show. Screen context stays off; allow notifications for AnF to use it.");if(ScreenCaptureService.stateListener!=null)ScreenCaptureService.stateListener.run();}}
  }
  private void deliverCapture(){
    if(!quickReady||pendingCapture==null||closing)return;
    Intent intent=pendingCapture;pendingCapture=null;String action=intent.getAction();
    if("com.coucou.QUICK_NOTE".equals(action))web.evaluateJavascript("window.coucouQuickCapture && window.coucouQuickCapture()",null);
    else if(Intent.ACTION_SEND.equals(action)&&"text/plain".equals(intent.getType())&&intent.getParcelableExtra(Intent.EXTRA_STREAM)==null){String shared=intent.getStringExtra(Intent.EXTRA_TEXT);if(shared!=null)web.evaluateJavascript("window.coucouQuickCapture && window.coucouQuickCapture("+JSONObject.quote(shared.substring(0,Math.min(shared.length(),10000)))+")",null);}
    else if(Intent.ACTION_SEND_MULTIPLE.equals(action)){
      java.util.ArrayList<Uri> uris=intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
      if(uris!=null)for(Uri uri:uris)if(uri!=null)deliverSharedDocument(uri,intent.getType());
    }
    else if(Intent.ACTION_SEND.equals(action)||Intent.ACTION_VIEW.equals(action)){
      Uri uri=Intent.ACTION_VIEW.equals(action)?intent.getData():(Uri)intent.getParcelableExtra(Intent.EXTRA_STREAM);
      if(uri!=null)deliverSharedDocument(uri,intent.getType());
    }
  }
  // Shared/opened document: read it here (20 MB cap for the base64 bridge),
  // hand name + bytes to the page, which parses it locally. The content
  // URI grant is used only for this read.
  // Extension for a shared file whose display name has none, from the
  // intent/resolver MIME type (file managers often serve books as
  // octet-stream or text/xml with extensionless names).
  private String extensionForMime(String mime){
    if(mime==null)return "";
    switch(mime.toLowerCase(Locale.ROOT)){
      case "application/pdf":return ".pdf";
      case "application/epub+zip":return ".epub";
      case "application/x-mobipocket-ebook":return ".mobi";
      case "application/vnd.amazon.ebook":return ".azw3";
      case "application/rtf":case "text/rtf":return ".rtf";
      case "application/x-fictionbook+xml":case "text/xml":case "application/xml":return ".fb2";
      case "text/plain":return ".txt";
      case "text/markdown":return ".md";
      case "text/html":return ".html";
      case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":return ".docx";
      case "application/vnd.oasis.opendocument.text":return ".odt";
      case "application/vnd.comicbook+zip":return ".cbz";
      case "image/vnd.djvu":return ".djvu";
      case "application/zip":return ".zip";
      case "audio/mp4":return ".m4a";
      case "audio/mpeg":return ".mp3";
      case "audio/ogg":return ".ogg";
      case "audio/opus":return ".opus";
      case "audio/wav":case "audio/x-wav":return ".wav";
      case "audio/flac":return ".flac";
      case "image/jpeg":return ".jpg";
      case "image/png":return ".png";
      case "image/webp":return ".webp";
      default:return "";
    }
  }
  private void deliverSharedDocument(Uri uri,String intentMime){
    vaultWorker.execute(()->{
      try{
        String name="document";
        try(android.database.Cursor cursor=getContentResolver().query(uri,new String[]{android.provider.OpenableColumns.DISPLAY_NAME},null,null,null)){
          if(cursor!=null&&cursor.moveToFirst()){String found=cursor.getString(0);if(found!=null&&!found.isEmpty())name=found;}
        }catch(Exception ignored){}
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        try(InputStream in=getContentResolver().openInputStream(uri)){
          if(in==null)throw new IOException("unreadable");
          byte[] buffer=new byte[65536];int read;
          while((read=in.read(buffer))!=-1){out.write(buffer,0,read);if(out.size()>20*1024*1024)throw new IOException("too large");}
        }
        String base64=android.util.Base64.encodeToString(out.toByteArray(),android.util.Base64.NO_WRAP);
        String safeName=name;
        if(!safeName.contains(".")){
          String mime=intentMime;
          try{String resolved=getContentResolver().getType(uri);if(resolved!=null)mime=resolved;}catch(Exception ignored){}
          safeName=safeName+extensionForMime(mime);
        }
        final String deliverName=safeName;
        runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.coucouSharedDocument && window.coucouSharedDocument("+JSONObject.quote(deliverName)+","+JSONObject.quote(base64)+")",null);});
      }catch(Exception e){
        if(e instanceof IOException&&"too large".equals(e.getMessage())){
          notice("That shared file is over the 20 MB share limit. Open AnF and choose it from Documents instead (up to 50 MB, 200 MB for audio).");
        }else{
          notice("That shared document could not be read here. Open AnF and choose it from Documents instead.");
        }
      }
    });
  }
  private static boolean isLocalOrigin(Uri u){
    return "https".equals(u.getScheme())&&("coucou.local".equals(u.getEncodedAuthority())||"coucou.local:443".equals(u.getEncodedAuthority()));
  }
  private static boolean allowedMusicHost(String host){
    if(host==null)return false;host=host.toLowerCase(Locale.ROOT);
    for(String suffix:new String[]{"itunes.apple.com","mzstatic.com","archive.org","audius.co","ytimg.com","lrclib.net"})
      if(host.equals(suffix)||host.endsWith("."+suffix))return true;
    return false;
  }
  private WebResourceResponse blocked(){return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
  private void notice(String text){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.nativeNotice && window.nativeNotice("+JSONObject.quote(text)+")",null);});}
  @Override public void onBackPressed(){web.evaluateJavascript("typeof window.nativeBack === 'function' && window.nativeBack()",handled->{if(!"true".equals(handled))moveTaskToBack(true);});}
  public class LocalActions {
    @JavascriptInterface public boolean spotubeAvailable(){
      boolean supported=false;for(String abi:android.os.Build.SUPPORTED_ABIS)if("arm64-v8a".equals(abi)||"x86_64".equals(abi))supported=true;
      if(!supported)return false;
      try{Class.forName("com.coucou.workspace.SpotubeHost");return true;}catch(ClassNotFoundException e){return false;}
    }
    @JavascriptInterface public void spotubeRequest(String id,String operation){
      if(id==null||!id.matches("[0-9]{1,12}"))return;
      runOnUiThread(()->{
        java.util.function.BiConsumer<String,String> reply=(value,error)->{if(!closing)web.evaluateJavascript("window.anfSpotubeResult && window.anfSpotubeResult("+JSONObject.quote(id)+","+JSONObject.quote(error)+","+JSONObject.quote(value)+")",null);};
        try{
          Class<?> host=Class.forName("com.coucou.workspace.SpotubeHost");
          if("open".equals(operation)){host.getMethod("open",Activity.class).invoke(null,MainActivity.this);reply.accept("","");}
          else if(java.util.Arrays.asList("status","play","pause","previous","next").contains(operation))host.getMethod("request",Activity.class,String.class,java.util.function.BiConsumer.class).invoke(null,MainActivity.this,operation,reply);
          else reply.accept("","Unsupported music operation.");
        }catch(Exception|LinkageError e){reply.accept("","Embedded Spotube is unavailable in this build.");}
      });
    }
    @JavascriptInterface public String deskSnapshot(){return DeskAccessibilityService.snapshotJson();}
    @JavascriptInterface public String deskInvoke(String id,boolean approve,String name,String role,String windowId,double x,double y,double w,double h){return DeskAccessibilityService.invoke(id,approve,name,role,windowId,x,y,w,h);}
    @JavascriptInterface public void screenCaptureStart(String token){if(!brainTokenOk(token)){notice("Screen context is still starting. Try again in a moment.");return;}runOnUiThread(()->{if(android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED){screenStartAfterNotificationPermission=true;requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},8);return;}launchScreenConsent();});}
    @JavascriptInterface public void screenCaptureStop(String token){if(brainTokenOk(token)){screenConsentPending=false;screenStartAfterNotificationPermission=false;ScreenCaptureService.requestStop(MainActivity.this);}}
    @JavascriptInterface public String screenCaptureStatus(){return ScreenCaptureService.statusJson();}
    @JavascriptInterface public String screenCaptureFrame(String token){return brainTokenOk(token)?ScreenCaptureService.frameBase64():"";}
    // Computer-use hands lane: grants/approvals stored natively in the
    // Desk service. The brain token alone is NOT authority: every
    // authority change (grant, auto-approve on, one-shot approval)
    // additionally needs a native human confirmation dialog that web
    // content cannot draw or tap. Token-only calls may only revoke,
    // disable auto-approve, or act under an existing grant. Any
    // uncertainty (timeout, dismiss, activity gone) denies.
    private boolean confirmNative(String title,String message){
      if(android.os.Looper.myLooper()==android.os.Looper.getMainLooper())return false;
      if(isFinishing()||isDestroyed())return false;
      java.util.concurrent.CountDownLatch done=new java.util.concurrent.CountDownLatch(1);
      java.util.concurrent.atomic.AtomicBoolean allowed=new java.util.concurrent.atomic.AtomicBoolean(false);
      java.util.concurrent.atomic.AtomicReference<android.app.AlertDialog> ref=new java.util.concurrent.atomic.AtomicReference<>();
      runOnUiThread(()->{
        try{
          android.app.AlertDialog dialog=new android.app.AlertDialog.Builder(MainActivity.this)
            .setTitle(title).setMessage(message).setCancelable(true)
            .setPositiveButton("Allow",(d,w)->{allowed.set(true);done.countDown();})
            .setNegativeButton("Deny",(d,w)->done.countDown())
            .setOnCancelListener(d->done.countDown())
            .create();
          ref.set(dialog);dialog.show();
        }catch(Exception e){done.countDown();}
      });
      boolean answered;
      try{answered=done.await(60,java.util.concurrent.TimeUnit.SECONDS);}
      catch(InterruptedException e){Thread.currentThread().interrupt();answered=false;}
      if(!answered){android.app.AlertDialog dialog=ref.get();if(dialog!=null)runOnUiThread(dialog::dismiss);return false;}
      return allowed.get();
    }
    @JavascriptInterface public String computerUseGrant(String token,String pkg){
      if(!brainTokenOk(token))return "not authorised; nothing happened";
      if(!confirmNative("Grant computer use?","Allow AnF to click, type, scroll and navigate in "+pkg+" while it is in the foreground? Send/delete/purchase and unrecognised clicks still ask each time. You can revoke any time."))
        return "denied in native confirmation; nothing happened";
      return DeskAccessibilityService.computerUseGrant(pkg);
    }
    @JavascriptInterface public String computerUseRevoke(String token,String pkg){return brainTokenOk(token)?DeskAccessibilityService.computerUseRevoke(pkg):"not authorised; nothing happened";}
    @JavascriptInterface public String computerUseSetAutoApprove(String token,boolean enabled){
      if(!brainTokenOk(token))return "not authorised; nothing happened";
      if(enabled&&!confirmNative("Auto-approve unknown clicks?","Allow unrecognised clicks in granted apps this session without asking each time? Send/delete/purchase/file steps and risky keys/typing still ask every time."))
        return "denied in native confirmation; auto-approve stays off, nothing happened";
      return DeskAccessibilityService.computerUseSetAutoApprove(enabled);
    }
    @JavascriptInterface public String computerUseApprove(String token,String pkg,String kind,String label,double x,double y,double toX,double toY,int dx,int dy,String text,String keysCsv,String target){
      if(!brainTokenOk(token))return "not authorised; nothing happened";
      String shownText=text==null?"":text;
      String preview=shownText.length()>120?shownText.substring(0,120)+"...":shownText;
      String detail="Allow this one exact action in "+pkg+"?\n"+kind+" \""+label+"\""
        +"\nAt "+(int)x+","+(int)y+" to "+(int)toX+","+(int)toY+" scroll dx="+dx+" dy="+dy
        +(shownText.isEmpty()?"":"\nTypes "+shownText.length()+" chars: \""+preview+"\"")
        +(keysCsv==null||keysCsv.isEmpty()?"":"\nKeys: "+keysCsv)
        +(target==null||target.isEmpty()?"":"\nTarget: "+target);
      if(!confirmNative("Approve computer-use step?",detail))
        return "denied in native confirmation; nothing happened";
      return DeskAccessibilityService.computerUseApprove(pkg,kind,label,x,y,toX,toY,dx,dy,text,keysCsv,target);
    }
    @JavascriptInterface public String computerUse(String token,String pkg,String kind,String label,double x,double y,double toX,double toY,int dx,int dy,String text,String keysCsv,String target){return brainTokenOk(token)?DeskAccessibilityService.computerUse(pkg,kind,label,x,y,toX,toY,dx,dy,text,keysCsv,target):"not authorised; nothing happened";}
    @JavascriptInterface public void deskOpenSettings(){runOnUiThread(()->{try{startActivity(new Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS));}catch(Exception e){notice("Open Android Settings > Accessibility > AnF Desk.");}});}
    // Wake alarm bridge. wakeSet takes JSON {wakeAt, firstCommitmentAt?,
    // prepMinutes?, travelMinutes?, bufferMinutes?, briefing?} (epoch ms)
    // and returns status JSON; it never claims "scheduled" without the
    // exact-alarm permission actually granted. See WakeScheduler.
    @JavascriptInterface public String wakeSet(String json){
      if(json==null||json.length()>4000)return WakeScheduler.errorStatus(MainActivity.this,"Wake request is too large. Existing alarm unchanged.").toString();
      try{
        JSONObject result=WakeScheduler.set(MainActivity.this,new JSONObject(json));
        if(result.optBoolean("scheduled",false))runOnUiThread(()->{
          if(android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},7108);
        });
        return result.toString();
      }
      catch(Exception e){return WakeScheduler.errorStatus(MainActivity.this,"Wake request could not be read. Existing alarm unchanged.").toString();}
    }
    @JavascriptInterface public String wakeCancel(String session){try{long displayed=session==null||session.isEmpty()?0:Long.parseLong(session);return WakeScheduler.cancel(MainActivity.this,displayed).toString();}catch(Exception e){return WakeScheduler.errorStatus(MainActivity.this,"Wake alarm could not be cancelled. Check its status and try again.").toString();}}
    @JavascriptInterface public String wakeStatus(){try{return WakeScheduler.status(MainActivity.this).toString();}catch(Exception e){return "{\"scheduled\":false,\"error\":\"Wake status could not be read from the Android app.\"}";}}
    @JavascriptInterface public void wakeOpenExactAlarmSettings(){runOnUiThread(()->{try{WakeScheduler.openExactAlarmSettings(MainActivity.this);}catch(Exception e){notice("Open Android Settings > Apps > AnF > Alarms & reminders, and allow exact alarms.");}});}
    @JavascriptInterface public void wakeOpenFullScreenSettings(){runOnUiThread(()->{try{WakeScheduler.openFullScreenSettings(MainActivity.this);}catch(Exception e){notice("Open Android Settings > Apps > AnF > Full-screen notifications, and allow them for the wake screen.");}});}
    @JavascriptInterface public void wakeOpenNotificationSettings(){runOnUiThread(()->{try{WakeScheduler.openNotificationSettings(MainActivity.this);}catch(Exception e){notice("Open Android Settings > Apps > AnF > Notifications, and allow notifications for the wake alarm.");}});}
    @JavascriptInterface public void wakeOpenBatterySettings(){runOnUiThread(()->{try{WakeScheduler.openBatterySettings(MainActivity.this);}catch(Exception e){notice("Open Android Settings > Apps > AnF > Battery, and allow unrestricted background use for the wake alarm.");}});}
    @JavascriptInterface public void mediaRequest(String id,String operation,String json){if(media!=null)media.request(id,operation,json);}
    @JavascriptInterface public void addonRequest(String id,String operation,String json){if(addons!=null)addons.request(id,operation,json);}
    @JavascriptInterface public void vaultRequest(String id,String operation,String json){
      if(id==null||!id.matches("[0-9]{1,12}"))return;
      if(operation==null||json==null||json.length()>17000000){vaultResult(id,"","Storage request exceeds the limit.");return;}
      if(vaultPending.incrementAndGet()>8){vaultPending.decrementAndGet();vaultResult(id,"","Storage is busy. Try again.");return;}
      try{vaultWorker.execute(()->{try{if(vault==null)vault=new VaultRepository(MainActivity.this);vaultResult(id,vault.request(operation,json),"");}catch(Exception|LinkageError e){String detail=e.getMessage();if(detail==null||detail.length()>160||detail.indexOf('/')>=0||detail.indexOf('\\')>=0)detail=e.getClass().getSimpleName();vaultResult(id,"","Encrypted storage could not complete this operation. "+detail+" Existing data was retained.");}finally{vaultPending.decrementAndGet();}});}catch(java.util.concurrent.RejectedExecutionException e){vaultPending.decrementAndGet();vaultResult(id,"","Workspace is closing. Reopen to retry.");}
    }

    @JavascriptInterface public void quickCaptureReady(){runOnUiThread(()->{quickReady=true;deliverCapture();});}
    @JavascriptInterface public void exportAudio(String name,String base64){
      if(base64==null||base64.length()>42666672){notice("Audio export exceeds 32 MB.");return;}
      final byte[] bytes;try{bytes=android.util.Base64.decode(base64,android.util.Base64.DEFAULT);}catch(IllegalArgumentException e){notice("Invalid audio export.");return;}
      if(bytes.length<44||bytes.length>32000000||bytes[0]!='R'||bytes[1]!='I'||bytes[2]!='F'||bytes[3]!='F'||bytes[8]!='W'||bytes[9]!='A'||bytes[10]!='V'||bytes[11]!='E'){notice("Invalid WAV export.");return;}
      runOnUiThread(()->{if(exportBytes!=null){notice("Finish the current export first.");return;}exportBytes=bytes;Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/wav").putExtra(Intent.EXTRA_TITLE,name.replaceAll("[^a-zA-Z0-9._ -]","_"));try{startActivityForResult(intent,2);}catch(Exception e){exportBytes=null;notice("Audio export picker unavailable.");}});
    }

    @JavascriptInterface public void linkRequest(String id,String code,String path,String json){
      if(!id.matches("[0-9]{1,12}"))return;
      if(!linking.compareAndSet(false,true)){linkResult(id,"", "Another connection request is running.");return;}
      new Thread(()->{String value="",error="";try{value=LocalLink.request(code,path,json);}catch(Exception e){error="Could not connect securely. Check the pairing code, same Wi-Fi, and Windows private-network firewall access.";}finally{linking.set(false);}linkResult(id,value,error);}).start();
    }
    @JavascriptInterface public void searchWeb(String query,boolean enabled){if(!enabled||query.trim().isEmpty()||query.length()>1000){notice("Turn on web search and enter public search terms under 1,000 characters.");return;}runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://duckduckgo.com/").buildUpon().appendQueryParameter("q",query).build()));}catch(Exception e){notice("Install a browser to search the web.");}});}
    @JavascriptInterface public void openProvider(String id){runOnUiThread(()->{
      String url;
      switch(id){case "chatgpt":url="https://chatgpt.com/";break;case "gemini":url="https://gemini.google.com/";break;case "claude":url="https://claude.ai/";break;case "notebooklm":url="https://notebooklm.google.com/";break;default:return;}
      try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}catch(Exception e){notice("Install a browser to open this service.");}
    });}
    // The WebView stays local-only. Only this native metadata request contacts GitHub.
    @JavascriptInterface public void checkUpdate(String id){
      if(id==null||!id.matches("[0-9]{1,12}")||!checkingUpdate.compareAndSet(false,true))return;
      new Thread(()->{
        String reply;
        try{reply=AndroidReleaseCheck.fetch();}
        finally{checkingUpdate.set(false);}
        String result=reply;
        runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.anfUpdateResult && window.anfUpdateResult("+JSONObject.quote(id)+","+JSONObject.quote(result)+")",null);});
      },"anf-update-check").start();
    }
    // In-app update download (Dec 28, 2026): one tap downloads the exact
    // contract APK inside AnF with progress/Pause/Resume and SHA-256
    // verification; Android's installer is the operating system's step.
    private final java.util.concurrent.atomic.AtomicBoolean updateDownloading=new java.util.concurrent.atomic.AtomicBoolean(false);
    private final java.util.concurrent.atomic.AtomicBoolean updateCancel=new java.util.concurrent.atomic.AtomicBoolean(false);
    private volatile java.io.File verifiedUpdate;
    @JavascriptInterface public void downloadUpdate(String id,String url,String size,String digest){
      if(id==null||!id.matches("[0-9]{1,12}"))return;
      long bytes;try{bytes=Long.parseLong(size);}catch(Exception e){bytes=0;}
      if(!UpdateDownloader.validRequest(url,bytes,digest)){updateDownloadResult(id,"That update file is not on the release contract, so nothing was downloaded.");return;}
      if(!updateDownloading.compareAndSet(false,true)){updateDownloadResult(id,"An update download is already running.");return;}
      updateCancel.set(false);
      long total=bytes;
      new Thread(()->{
        String error="";
        try{
          java.io.File dir=new java.io.File(getCacheDir(),"updates");
          verifiedUpdate=UpdateDownloader.download(dir,url,total,digest,updateCancel,
            (phase,done,all)->updateProgress(phase,done,all));
        }catch(Exception e){error=e.getMessage()==null?"The update download failed. Tap Resume to try again.":e.getMessage();}
        finally{updateDownloading.set(false);}
        updateDownloadResult(id,error);
      },"anf-update-download").start();
    }
    @JavascriptInterface public void cancelUpdateDownload(){updateCancel.set(true);}
    /** Hand the verified APK to Android's installer. Returns installer|settings|missing. */
    @JavascriptInterface public String installUpdate(){
      // Only the file verified in this session may be handed to the
      // installer; after a restart, Update now re-verifies instantly.
      java.io.File file=verifiedUpdate;
      if(file==null||!file.isFile())return "missing";
      final java.io.File apk=file;
      if(!getPackageManager().canRequestPackageInstalls()){
        runOnUiThread(()->{try{startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getPackageName())));}catch(Exception e){notice("Allow AnF to install updates in Android Settings, then tap Install update again.");}});
        return "settings";
      }
      runOnUiThread(()->{try{
        Uri uri=Uri.parse("content://"+ApkProvider.AUTHORITY+"/updates/"+apk.getName());
        Intent intent=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive")
          .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(intent);
      }catch(Exception e){notice("Android's installer could not open. The verified update is kept in AnF.");}});
      return "installer";
    }
    @JavascriptInterface public void openSpotify(){runOnUiThread(()->{
      try{
        Intent launch=getPackageManager().getLaunchIntentForPackage("com.spotify.music");
        if(launch!=null)startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        else startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://open.spotify.com")));
      }catch(Exception e){notice("Install Spotify, or a browser, to open it.");}
    });}
    @JavascriptInterface public void copy(String text){if(text.length()>200000)return;runOnUiThread(()->{android.content.ClipboardManager clipboard=(android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);clipboard.setPrimaryClip(android.content.ClipData.newPlainText("AnF",text));notice("Copied. Paste it into your chosen browser service when ready.");});}
    @JavascriptInterface public void export(String name,String text,String mime){
      if(text.getBytes(StandardCharsets.UTF_8).length>16000000){notice("This export exceeds 16 MB. Export a smaller conversation.");return;}
      if(!Arrays.asList("text/plain","text/markdown","text/html","application/json","application/octet-stream").contains(mime))return;
      runOnUiThread(()->{if(exportBytes!=null){notice("Finish the current export first.");return;}exportBytes=text.getBytes(StandardCharsets.UTF_8);Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE,name.replaceAll("[^a-zA-Z0-9._ -]","_"));try{startActivityForResult(i,2);}catch(Exception e){exportBytes=null;notice("The export picker could not open.");}});
    }

    @JavascriptInterface public void downloadAudio(String id,String url){
      if(id==null||!id.matches("[0-9]{1,16}")||url==null||url.length()>2000||!url.startsWith("https://")){downloadResult(id,"","Only https audio can be saved.");return;}
      vaultWorker.execute(()->{
        java.net.HttpURLConnection conn=null;
        try{
          conn=SafeHttps.open(url);
          int code=conn.getResponseCode();
          if(code<200||code>=300){downloadResult(id,"","Download failed ("+code+").");return;}
          String type=conn.getContentType();
          if(type!=null){String mime=type.split(";",2)[0].trim().toLowerCase(java.util.Locale.ROOT);if(!(mime.startsWith("audio/")||mime.equals("application/ogg")||mime.equals("application/octet-stream")||mime.equals("binary/octet-stream"))){downloadResult(id,"","That address did not return audio.");return;}}
          java.io.File dir=new java.io.File(getCacheDir(),"podcasts");if(!dir.isDirectory()&&!dir.mkdirs()){downloadResult(id,"","Could not store the episode.");return;}
          java.io.File out=new java.io.File(dir,id+".mp3");
          try(java.io.InputStream in=conn.getInputStream();java.io.OutputStream file=new java.io.FileOutputStream(out)){
            byte[] buf=new byte[16384];int n;long total=0;
            while((n=in.read(buf))>=0){total+=n;if(total>80_000_000L){file.close();out.delete();downloadResult(id,"","That episode is over 80 MB.");return;}file.write(buf,0,n);}
          }
          downloadResult(id,"https://coucou.local/podcast-file/"+id+".mp3","");
        }catch(Exception e){downloadResult(id,"","Could not download that episode.");}
        finally{if(conn!=null)conn.disconnect();}
      });
    }
    private void downloadResult(String id,String path,String error){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.coucouDownloadResult && window.coucouDownloadResult("+JSONObject.quote(id)+","+JSONObject.quote(path)+","+JSONObject.quote(error)+")",null);});}
    @JavascriptInterface public void fetchRss(String id,String url){
      if(id==null||!id.matches("[0-9]{1,16}")||url==null||url.length()>2000)return;
      if(!url.startsWith("https://")){feedResult(id,"","Only https feeds are allowed.");return;}
      vaultWorker.execute(()->{
        java.net.HttpURLConnection conn=null;
        try{
          conn=SafeHttps.open(url);
          int code=conn.getResponseCode();
          if(code<200||code>=300){feedResult(id,"","Feed request failed ("+code+").");return;}
          int max=1500000;
          java.io.InputStream in=conn.getInputStream();
          ByteArrayOutputStream out=new ByteArrayOutputStream();
          byte[] buf=new byte[8192];int n,total=0;
          while((n=in.read(buf))>=0){total+=n;if(total>max){feedResult(id,"","Feed is too large.");return;}out.write(buf,0,n);}
          feedResult(id,out.toString(StandardCharsets.UTF_8.name()),"");
        }catch(Exception e){feedResult(id,"","Could not load that feed.");}
        finally{if(conn!=null)conn.disconnect();}
      });
    }
    private void feedResult(String id,String text,String error){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.coucouFeedResult && window.coucouFeedResult("+JSONObject.quote(id)+","+JSONObject.quote(text)+","+JSONObject.quote(error)+")",null);});}
    @JavascriptInterface public void speak(String text){runOnUiThread(()->{if(!speechReady){notice("Android read-aloud is not ready. Check installed voice data.");return;}speech.stop();int max=TextToSpeech.getMaxSpeechInputLength()-100;boolean queued=false;for(int start=0;start<text.length();){int end=Math.min(text.length(),start+max);if(end<text.length()){int stop=text.lastIndexOf('.',end);if(stop>start+max/2)end=stop+1;}if(speech.speak(text.substring(start,end),TextToSpeech.QUEUE_ADD,null,"coucou-"+start)!=TextToSpeech.ERROR)queued=true;start=end;}notice(queued?"Reading with your Android voice.":"Android read-aloud could not start. Check installed voice data.");});}
    @JavascriptInterface public void speakPart(String text,float rate,String id){if(text.length()>2000||id.length()>30)return;runOnUiThread(()->{if(!speechReady){speechError(id);return;}speech.stop();speech.setSpeechRate(Math.max(.75f,Math.min(2.5f,rate)));speech.setPitch(Math.max(.5f,Math.min(2f,speechPitch)));if(speech.speak(text,TextToSpeech.QUEUE_FLUSH,null,id)==TextToSpeech.ERROR)speechError(id);});}
    @JavascriptInterface public String voicesJson(){if(!speechReady||speech.getVoices()==null)return "[]";org.json.JSONArray out=new org.json.JSONArray();for(android.speech.tts.Voice v:speech.getVoices()){try{org.json.JSONObject o=new org.json.JSONObject();o.put("name",v.getName());o.put("locale",v.getLocale()==null?"":v.getLocale().toLanguageTag());o.put("network",v.isNetworkConnectionRequired());o.put("installed",v.getFeatures()!=null&&!v.getFeatures().contains(PhoneBrainRules.VOICE_NOT_INSTALLED));o.put("local",isLocalInstalled(v));out.put(o);}catch(Exception ignored){}}return out.toString();}
    @JavascriptInterface public void setVoice(String name,float pitch){speechPitch=Math.max(.5f,Math.min(2f,pitch));runOnUiThread(()->{if(!speechReady)return;speech.setPitch(speechPitch);if(name!=null&&!name.isEmpty()&&speech.getVoices()!=null){for(android.speech.tts.Voice v:speech.getVoices()){if(name.equals(v.getName())){speech.setVoice(v);break;}}}});}
    @JavascriptInterface public String brainStatus(){return brain==null?"{\"available\":false,\"state\":\"none\",\"models\":[],\"readyModel\":null}":brain.statusJson();}
    @JavascriptInterface public void brainDownload(String id,String modelId,String token){if(id==null||!id.matches("[0-9]{1,12}")||brain==null)return;if(!brainTokenOk(token)){brainResult(id,"","Phone brain is still starting. Try again in a moment.");return;}brain.download(id,modelId);}
    @JavascriptInterface public void brainAsk(String id,String modelId,String prompt,String historyJson,String token){if(id==null||!id.matches("[0-9]{1,12}")||brain==null)return;if(!brainTokenOk(token)){brainResult(id,"","Phone brain is still starting. Try again in a moment.");return;}if(historyJson!=null&&historyJson.length()>20000){brainResult(id,"","Recent chat is too long for the phone brain.");return;}brain.ask(id,modelId,prompt,historyJson);}
    @JavascriptInterface public void brainCancel(String token){if(brain!=null&&brainTokenOk(token))brain.cancel();}
    @JavascriptInterface public void brainCancelKind(String token,String kind){if(brain==null||!brainTokenOk(token))return;if("generate".equals(kind))brain.cancel(PhoneBrainRules.Arbiter.Holder.GENERATE);else if("download".equals(kind))brain.cancel(PhoneBrainRules.Arbiter.Holder.DOWNLOAD);}
    @JavascriptInterface public void brainDelete(String id,String modelId,String token){if(id==null||!id.matches("[0-9]{1,12}")||brain==null)return;if(!brainTokenOk(token)){brainResult(id,"","Phone brain is still starting. Try again in a moment.");return;}brain.delete(id,modelId);}
    // Private generated text is spoken only by a verified installed,
    // non-network voice. A chosen reader voice that needs the network (or
    // whose data is not installed) is refused, never silently replaced by
    // the default voice; with no chosen voice the current voice must pass
    // the same check, else a local voice for its language is used, else
    // the caller stays text-only. No automatic download, no cloud fallback.
    private boolean isLocalInstalled(android.speech.tts.Voice v){
      try{return v!=null&&PhoneBrainRules.isLocalInstalledVoice(v.isNetworkConnectionRequired(),v.getFeatures());}
      catch(RuntimeException e){return false;}
    }
    private android.speech.tts.Voice resolveLocalVoice(String chosenName){
      java.util.Set<android.speech.tts.Voice> voices;
      try{voices=speech.getVoices();}catch(RuntimeException e){return null;}
      if(voices==null||voices.isEmpty())return null;
      if(chosenName!=null&&!chosenName.isEmpty()){
        for(android.speech.tts.Voice v:voices)if(chosenName.equals(v.getName()))return isLocalInstalled(v)?v:null;
        return null;
      }
      android.speech.tts.Voice current=null;
      try{current=speech.getVoice();}catch(RuntimeException ignored){}
      if(isLocalInstalled(current))return current;
      String language=current!=null&&current.getLocale()!=null?current.getLocale().getLanguage():Locale.getDefault().getLanguage();
      for(android.speech.tts.Voice v:voices)
        if(isLocalInstalled(v)&&v.getLocale()!=null&&language.equals(v.getLocale().getLanguage()))return v;
      return null;
    }
    @JavascriptInterface public boolean speakQueued(String text,String token,float rate,String voiceName,float pitch){
      if(text==null||text.isEmpty()||text.length()>2000||!brainTokenOk(token)||!speechReady||speech==null)return false;
      final android.speech.tts.Voice voice=resolveLocalVoice(voiceName);
      if(voice==null)return false;
      // Synchronous, so the boolean is a receipt: true only when the
      // verified local voice actually accepted the utterance. (Previously
      // this returned true before the UI thread ran, so a failed setVoice
      // still reported "spoken".) Re-verify and re-apply the voice here so
      // a voice change in between cannot route this text to a network voice.
      if(!speechReady||!isLocalInstalled(voice))return false;
      if(speech.setVoice(voice)==TextToSpeech.ERROR)return false;
      speech.setSpeechRate(Math.max(.75f,Math.min(2.5f,rate)));
      speech.setPitch(Math.max(.5f,Math.min(2f,pitch)));
      return speech.speak(text,TextToSpeech.QUEUE_ADD,null,"brain-"+System.nanoTime())!=TextToSpeech.ERROR;
    }
    @JavascriptInterface public void haptic(){runOnUiThread(()->web.performHapticFeedback(android.view.HapticFeedbackConstants.CLOCK_TICK));}
    @JavascriptInterface public void stopSpeaking(){runOnUiThread(()->speech.stop());}
  }
  private void speechError(String id){notice("Read-aloud could not continue. Check installed voice data.");runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.coucouSpeechError && window.coucouSpeechError("+JSONObject.quote(id)+")",null);});}
  private void linkResult(String id,String value,String error){runOnUiThread(()->{if(!closing)web.evaluateJavascript("window.linkResult && window.linkResult("+JSONObject.quote(id)+","+JSONObject.quote(value)+","+JSONObject.quote(error)+")",null);});}
  private void launchScreenConsent(){try{android.media.projection.MediaProjectionManager m=(android.media.projection.MediaProjectionManager)getSystemService(MEDIA_PROJECTION_SERVICE);screenConsentPending=true;startActivityForResult(m.createScreenCaptureIntent(),7);}catch(Exception e){screenConsentPending=false;notice("Screen capture consent could not open on this device.");}}
  @Override protected void onActivityResult(int request,int result,Intent data){
    super.onActivityResult(request,result,data);
    if(request==1&&picker!=null){
      ArrayList<Uri> selected=new ArrayList<>();
      if(result==RESULT_OK&&data!=null){if(data.getClipData()!=null){for(int n=0;n<Math.min(100,data.getClipData().getItemCount());n++)selected.add(data.getClipData().getItemAt(n).getUri());}else if(data.getData()!=null)selected.add(data.getData());}
      picker.onReceiveValue(selected.isEmpty()?null:selected.toArray(new Uri[0]));picker=null;
    }
    if(request==7){boolean pending=screenConsentPending;screenConsentPending=false;if(!pending){notice("Screen capture was stopped before consent finished, so it stays off.");}else if(result==RESULT_OK&&data!=null){Intent svc=new Intent(this,ScreenCaptureService.class);svc.setAction(ScreenCaptureService.ACTION_START);svc.putExtra("resultCode",result);svc.putExtra("data",data);if(android.os.Build.VERSION.SDK_INT>=26)startForegroundService(svc);else startService(svc);notice("Screen context live. The notification is your indicator; Stop is one tap.");}else{notice("Screen-capture consent declined. Screen context stays off.");if(ScreenCaptureService.stateListener!=null)ScreenCaptureService.stateListener.run();}}
    if(request==2){byte[] bytes=exportBytes;exportBytes=null;if(result==RESULT_OK&&data!=null&&bytes!=null){new Thread(()->{try(OutputStream out=getContentResolver().openOutputStream(data.getData())){if(out==null)throw new IOException();out.write(bytes);notice("Export saved.");}catch(Exception e){notice("Could not save this export.");}}).start();}else notice("Export cancelled.");}
  }
  @Override public void onTrimMemory(int level){super.onTrimMemory(level);if(brain!=null&&level>=android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW)brain.trimMemory();}
  @Override protected void onDestroy(){closing=true;ScreenCaptureService.requestStop(this);if(brain!=null)brain.close();if(media!=null)media.close();if(addons!=null)addons.close();vaultWorker.shutdown();if(picker!=null)picker.onReceiveValue(null);if(speech!=null){speech.stop();speech.shutdown();}if(web!=null)web.destroy();super.onDestroy();}
}
