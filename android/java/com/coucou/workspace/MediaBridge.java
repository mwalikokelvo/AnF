package com.coucou.workspace;

import android.Manifest;
import android.app.Activity;
import android.content.ContentUris;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.os.Build;
import android.provider.MediaStore;
import android.content.ComponentName;
import android.net.Uri;
import android.util.Base64;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.google.common.util.concurrent.ListenableFuture;
import org.json.*;
import java.io.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

/** Chunked local audio intake and a narrow controller bridge. No remote URIs. */
final class MediaBridge {
  interface Reply {void send(String id,String value,String error);}
  private final Activity activity;private final Reply reply;private final File folder;
  private final ExecutorService worker=Executors.newSingleThreadExecutor();
  private final AtomicInteger pending=new AtomicInteger();
  private final ListenableFuture<MediaController> controller;
  private volatile boolean closed;
  private File partial;private String importId,extension,expectedHash;private long expectedSize,written;
  private OutputStream output;private MessageDigest digest;
  MediaBridge(Activity activity,Reply reply){this.activity=activity;this.reply=reply;folder=new File(activity.getFilesDir(),"vault/audio/files");controller=new MediaController.Builder(activity,new SessionToken(activity,new ComponentName(activity,PlaybackService.class))).buildAsync();}
  private static String id(JSONObject data)throws Exception{String id=data.getString("track");if(!id.matches("[a-zA-Z0-9-]{1,64}"))throw new IOException("Invalid track");return id;}
  private static String ext(JSONObject data)throws Exception{String ext=data.getString("ext").toLowerCase(Locale.ROOT);if(!Arrays.asList("mp3","m4a","aac","wav","flac","ogg","opus","wma","aif","aiff","amr","alac").contains(ext))throw new IOException("Unsupported audio extension");return ext;}
  private static String hex(byte[] bytes){StringBuilder s=new StringBuilder();for(byte b:bytes)s.append(String.format(Locale.ROOT,"%02x",b&255));return s.toString();}
  void request(String request,String operation,String json){
    if(closed||request==null||!request.matches("[0-9]{1,12}"))return;
    if(json==null||json.length()>1_100_000||operation==null){reply.send(request,"","Audio request exceeds its limit.");return;}
    if(pending.incrementAndGet()>8){pending.decrementAndGet();reply.send(request,"","Audio is busy. Try again.");return;}
    try{worker.execute(()->{
      boolean handedOff=false;
      try{
        if(closed)return;
        JSONObject data=new JSONObject(json);
        if(operation.startsWith("library_")){
          reply.send(request,library(operation).toString(),"");
        }else if(operation.startsWith("import_")){
          try{reply.send(request,importFile(operation,data).toString(),"");}
          catch(Exception e){if(data.optString("track").equals(importId))abortImport();throw e;}
        }else{
          if(!controller.isDone())throw new IOException("Player is starting");
          activity.runOnUiThread(()->{
            try{if(!closed)reply.send(request,control(controller.get(),operation,data).toString(),"");}
            catch(Exception e){reply.send(request,"","Native audio could not complete this action.");}
            finally{pending.decrementAndGet();}
          });
          handedOff=true;
        }
      }catch(Exception e){reply.send(request,"","Audio action failed. Check storage, file size and format, or try again after the player starts. Originals are unchanged.");}
      finally{if(!handedOff)pending.decrementAndGet();}
    });}catch(RejectedExecutionException e){pending.decrementAndGet();reply.send(request,"","Audio is closing.");}
  }
  private boolean libraryPermission(){
    String permission=Build.VERSION.SDK_INT>=33?Manifest.permission.READ_MEDIA_AUDIO:Manifest.permission.READ_EXTERNAL_STORAGE;
    return activity.checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED;
  }
  private JSONObject library(String operation)throws Exception{
    if(operation.equals("library_permission")){
      ArrayList<String> wanted=new ArrayList<>();
      wanted.add(Build.VERSION.SDK_INT>=33?Manifest.permission.READ_MEDIA_AUDIO:Manifest.permission.READ_EXTERNAL_STORAGE);
      if(Build.VERSION.SDK_INT>=33)wanted.add(Manifest.permission.POST_NOTIFICATIONS);
      activity.runOnUiThread(()->activity.requestPermissions(wanted.toArray(new String[0]),41));
      return new JSONObject().put("requested",true).put("permission",libraryPermission());
    }
    if(!operation.equals("library_list"))throw new IOException("Unknown library action");
    if(!libraryPermission())return new JSONObject().put("permission",false).put("items",new JSONArray());
    JSONArray items=new JSONArray();
    String[] projection={MediaStore.Audio.Media._ID,MediaStore.Audio.Media.TITLE,MediaStore.Audio.Media.ARTIST,MediaStore.Audio.Media.ALBUM,MediaStore.Audio.Media.DURATION};
    try(Cursor cursor=activity.getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,projection,
        MediaStore.Audio.Media.IS_MUSIC+"!=0",null,MediaStore.Audio.Media.TITLE+" COLLATE NOCASE ASC")){
      boolean truncated=false;
      if(cursor!=null)while(cursor.moveToNext()){
        if(items.length()>=1000){truncated=true;break;}
        String title=cursor.getString(1);if(title==null||title.trim().isEmpty())continue;
        items.put(new JSONObject().put("id",cursor.getLong(0)).put("title",title)
          .put("artist",cursor.isNull(2)?"":cursor.getString(2))
          .put("album",cursor.isNull(3)?"":cursor.getString(3))
          .put("duration",Math.max(0,cursor.getLong(4))));
      }
    }
    return new JSONObject().put("permission",true).put("items",items).put("truncated",truncated);
  }
  private synchronized JSONObject importFile(String operation,JSONObject data)throws Exception{
    String track=id(data);
    if(operation.equals("import_begin")){
      if(output!=null)throw new IOException("Import already active");
      String ext=ext(data),hash=data.getString("sha256");long size=data.getLong("size");
      if(size<1||size>16_000_000||!hash.matches("[0-9a-f]{64}"))throw new IOException("Invalid import size/hash");
      if(!folder.isDirectory()&&!folder.mkdirs())throw new IOException("Cannot create audio library");
      File existing=new File(folder,track+"."+ext);if(existing.isFile()&&existing.length()==size){MessageDigest check=MessageDigest.getInstance("SHA-256");try(InputStream stream=new FileInputStream(existing)){byte[] block=new byte[65536];int n;while((n=stream.read(block))!=-1)check.update(block,0,n);}if(hex(check.digest()).equals(hash))return new JSONObject().put("existing",true);}
      long total=0;int count=0;File[] files=folder.listFiles();if(files!=null)for(File f:files){if(f.isFile()){total+=f.length();count++;}}
      if(total+size>384_000_000||count>=100)throw new IOException("Native audio library full");
      partial=new File(folder,track+"-"+UUID.randomUUID().toString()+".part");output=new FileOutputStream(partial,false);digest=MessageDigest.getInstance("SHA-256");importId=track;extension=ext;expectedHash=hash;expectedSize=size;written=0;return new JSONObject().put("existing",false);
    }
    if(!track.equals(importId)||output==null)throw new IOException("No active import");
    if(operation.equals("import_abort")){abortImport();return new JSONObject().put("aborted",true);}
    if(operation.equals("import_chunk")){byte[] bytes=Base64.decode(data.getString("base64"),Base64.NO_WRAP);if(bytes.length>750_000||written+bytes.length>expectedSize)throw new IOException("Invalid audio chunk");output.write(bytes);digest.update(bytes);written+=bytes.length;return new JSONObject().put("received",written);}
    if(!operation.equals("import_finish"))throw new IOException("Unknown import action");
    output.flush();((FileOutputStream)output).getFD().sync();output.close();output=null;
    if(written!=expectedSize||!hex(digest.digest()).equals(expectedHash)){abortImport();throw new IOException("Audio verification failed");}
    Files.move(partial.toPath(),new File(folder,importId+"."+extension).toPath(),StandardCopyOption.REPLACE_EXISTING,StandardCopyOption.ATOMIC_MOVE);partial=null;importId=null;return new JSONObject().put("verified",true);
  }
  private synchronized void abortImport(){try{if(output!=null)output.close();}catch(IOException ignored){}output=null;if(partial!=null)partial.delete();partial=null;importId=null;}
  private synchronized JSONObject control(MediaController player,String operation,JSONObject data)throws Exception{
    if(operation.equals("queue")){
      JSONArray items=data.getJSONArray("items");if(items.length()<1||items.length()>100)throw new IOException("Invalid queue size");
      ArrayList<MediaItem> queue=new ArrayList<>();for(int i=0;i<items.length();i++){JSONObject item=items.getJSONObject(i);String track=id(item),ext=ext(item);File file=new File(folder,track+"."+ext);if(!file.isFile())throw new IOException("Missing imported audio");
        MediaMetadata metadata=new MediaMetadata.Builder().setTitle(item.optString("title","Audio").substring(0,Math.min(160,item.optString("title","Audio").length()))).setArtist(item.optString("artist","")).setAlbumTitle(item.optString("album","")).build();
        queue.add(new MediaItem.Builder().setMediaId(track).setUri(Uri.fromFile(file)).setMediaMetadata(metadata).build());
      }
      player.setMediaItems(queue);player.setRepeatMode(data.optString("repeat","off").equals("all")?Player.REPEAT_MODE_ALL:data.optString("repeat","off").equals("track")?Player.REPEAT_MODE_ONE:Player.REPEAT_MODE_OFF);player.prepare();player.play();
    }else if(operation.equals("queue_phone")){
      JSONArray items=data.getJSONArray("items");if(items.length()<1||items.length()>100)throw new IOException("Invalid queue size");
      int index=Math.max(0,Math.min(items.length()-1,data.optInt("index",0)));
      ArrayList<MediaItem> queue=new ArrayList<>();
      for(int i=0;i<items.length();i++){JSONObject item=items.getJSONObject(i);long mediaId=item.getLong("id");if(mediaId<1)throw new IOException("Invalid phone track");
        String title=item.optString("title","Audio");if(title.length()>160)title=title.substring(0,160);
        MediaMetadata metadata=new MediaMetadata.Builder().setTitle(title).setArtist(item.optString("artist","")).setAlbumTitle(item.optString("album","")).build();
        queue.add(new MediaItem.Builder().setMediaId("phone:"+mediaId)
          .setUri(ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,mediaId))
          .setMediaMetadata(metadata).build());
      }
      player.setRepeatMode(Player.REPEAT_MODE_OFF);player.setMediaItems(queue,index,0);player.prepare();player.play();
    }else if(operation.equals("play_remote")){String url=data.getString("url");if(!url.startsWith("https://")||url.length()>2000||url.contains("@"))throw new IOException("Only https audio");String title=data.optString("title","Podcast");if(title.length()>160)title=title.substring(0,160);MediaMetadata metadata=new MediaMetadata.Builder().setTitle(title).setArtist(data.optString("artist","")).build();player.setMediaItem(new MediaItem.Builder().setUri(Uri.parse(url)).setMediaMetadata(metadata).build());double positionSec=data.optDouble("position",0.0);if(positionSec>0)player.seekTo((long)(positionSec*1000));player.prepare();player.play();
    }else if(operation.equals("clear")){
      if(output!=null)throw new IOException("Finish the active import first");player.stop();player.clearMediaItems();File[] copies=folder.listFiles();if(copies!=null)for(File copy:copies){if(copy.isFile()&&copy.getName().matches("[a-zA-Z0-9-]{1,110}\\.(mp3|m4a|aac|wav|flac|ogg|opus|wma|aif|aiff|amr|alac|part)")&&!copy.delete())throw new IOException("Could not remove a background copy");}
    }else if(operation.equals("play"))player.play();else if(operation.equals("pause"))player.pause();else if(operation.equals("next"))player.seekToNextMediaItem();else if(operation.equals("previous"))player.seekToPreviousMediaItem();else if(operation.equals("seek")){long position=data.getLong("position");if(position<0||position>86_400_000)throw new IOException("Invalid position");player.seekTo(position);}else if(operation.equals("stop")){player.stop();player.clearMediaItems();}else if(!operation.equals("status"))throw new IOException("Unknown media action");
    MediaItem item=player.getCurrentMediaItem();Object title=item==null?null:item.mediaMetadata.title;return new JSONObject().put("title",title==null?"":title.toString()).put("position",Math.max(0,player.getCurrentPosition())).put("duration",Math.max(0,player.getDuration())).put("playing",player.isPlaying()).put("playWhenReady",player.getPlayWhenReady()).put("count",player.getMediaItemCount()).put("index",player.getCurrentMediaItemIndex()).put("ended",player.getPlaybackState()==Player.STATE_ENDED).put("error",player.getPlayerError()!=null);
  }
  void close(){closed=true;worker.execute(this::abortImport);worker.shutdown();MediaController.releaseFuture(controller);}
}
