"""Synthetic JVM test of the actual WakeScheduler storage entry point.

Run with Python 3 and a Java 11+ source launcher. No Android/device access.
The fake reproduces SharedPreferences' memory-before-disk commit semantics.
"""
import pathlib
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
SOURCE = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "android/java/com/coucou/workspace/WakeScheduler.java"
LADDER = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else SOURCE.with_name("WakeLadder.java")
source = SOURCE.read_text()
storage = source[source.index("  static boolean userUnlocked("):
                 source.index("  /** Snapshot/restore")]
ladder = LADDER.read_text()
ladder = ladder[ladder.index("  public static boolean cancelAllowed("):
                ladder.index("  public static boolean snoozeAllowed(")]
harness = r"""
import java.util.*;
class WakeMigrationCheck {
  static class SharedPreferences {
    Map<String,Object> memory = new HashMap<>(), disk = new HashMap<>();
    String failKey;
    boolean failOnce, failRemovalOnce;
    Map<String,?> getAll() { return new HashMap<>(memory); }
    boolean contains(String k) { return memory.containsKey(k); }
    long getLong(String k,long d) { return (Long)memory.getOrDefault(k,d); }
    int getInt(String k,int d) { return (Integer)memory.getOrDefault(k,d); }
    boolean getBoolean(String k,boolean d) { return (Boolean)memory.getOrDefault(k,d); }
    String getString(String k,String d) { return (String)memory.getOrDefault(k,d); }
    Editor edit() { return new Editor(); }
    void reboot() { memory = new HashMap<>(disk); }
    class Editor {
      Map<String,Object> puts = new HashMap<>();
      Set<String> removals = new HashSet<>();
      boolean clear;
      Editor putBoolean(String k,boolean v) { puts.put(k,v); return this; }
      Editor putLong(String k,long v) { puts.put(k,v); return this; }
      Editor putInt(String k,int v) { puts.put(k,v); return this; }
      Editor putString(String k,String v) { puts.put(k,v); return this; }
      Editor remove(String k) { removals.add(k); return this; }
      Editor clear() { clear=true; return this; }
      boolean commit() {
        if(clear) memory.clear();
        removals.forEach(memory::remove);
        memory.putAll(puts);
        if(failOnce && puts.containsKey(failKey)) { failOnce=false; return false; }
        if(failRemovalOnce && removals.contains("briefing")) { failRemovalOnce=false; return false; }
        disk = new HashMap<>(memory);
        return true;
      }
    }
  }
  static class UserManager {
    boolean unlocked=true;
    boolean isUserUnlocked(){ return unlocked; }
  }
  static class Context {
    static final String USER_SERVICE="user";
    static final int MODE_PRIVATE=0;
    final UserManager users=new UserManager();
    final SharedPreferences device=new SharedPreferences(), legacy=new SharedPreferences(), privateLine=new SharedPreferences();
    int credentialReads;
    Runnable privateLookupHook;
    UserManager getSystemService(String name){ return users; }
    Context createDeviceProtectedStorageContext(){ return new Context(){
      @Override SharedPreferences getSharedPreferences(String n,int mode){return Context.this.device;}
    }; }
    SharedPreferences getSharedPreferences(String n,int mode){
      credentialReads++;
      if(!users.unlocked) throw new AssertionError("credential read while locked");
      if(n.equals("anf-wake-private") && privateLookupHook!=null){
        Runnable hook=privateLookupHook; privateLookupHook=null; hook.run();
      }
      return n.equals("anf-wake-private") ? privateLine : legacy;
    }
  }
  static class WakeLadder {
    LADDER_METHODS
  }
  static class WakeScheduler {
    static final String PREFS="anf-wake";
    static final String PRIVATE_PREFS="anf-wake-private";
    STORAGE_METHODS
  }
  static void check(boolean value,String msg){ if(!value) throw new AssertionError(msg); }
  static Context fixture(){
    Context c=new Context();
    c.legacy.edit().putBoolean("active",true).putLong("sessionId",100)
      .putLong("wakeAt",1000).putLong("ringAt",1600).putInt("snoozes",1)
      .putString("briefing","synthetic old line").commit();
    return c;
  }
  static void replacement(Context c,boolean active){
    c.device.edit().putBoolean("active",active).putLong("sessionId",200)
      .putLong("wakeAt",2000).putLong("ringAt",2000).commit();
  }
  static void markerFailure(){
    Context c=fixture();
    c.device.failKey="migrated"; c.device.failOnce=true;
    WakeScheduler.prefs(c);
    check(c.legacy.contains("active"),"legacy lost after failed marker");
    check(!c.device.getBoolean("migrated",false),"failed marker left cached as complete");
    c.device.failOnce=true;
    WakeScheduler.prefs(c);
    check(c.legacy.contains("active") && c.legacy.disk.containsKey("active"),
          "legacy lost on repeated marker failure");
    c.device.reboot(); c.privateLine.reboot(); c.legacy.reboot();
    WakeScheduler.prefs(c);
    check(c.device.getBoolean("migrated",false) && c.legacy.contains("active"),"retry not completed or source lost");
    check(c.device.getLong("ringAt",0)==1600 && c.device.getInt("snoozes",0)==1,"snoozed time lost");
    check(WakeScheduler.briefingText(c).equals("synthetic old line"),"same plan briefing lost");
  }
  static void adoption(){
    for(boolean active:new boolean[]{true,false}){
      Context c=fixture(); replacement(c,active);
      WakeScheduler.prefs(c);
      check(WakeScheduler.briefingText(c).isEmpty(),"old private line attached to replacement");
      check(c.device.getLong("sessionId",0)==200 && c.device.getBoolean("active",!active)==active,
            "replacement/cancelled plan resurrected");
      check(c.legacy.contains("active"),"ambiguous legacy deleted");
      c.device.reboot(); c.legacy.reboot();
      WakeScheduler.prefs(c);
      check(c.device.getLong("sessionId",0)==200 && c.legacy.contains("active"),"restart resurrected/deleted legacy");
    }
    Context c=fixture(); replacement(c,true);
    c.privateLine.edit().putString("briefing","new synthetic line")
      .putLong("briefingSession",200).commit();
    WakeScheduler.prefs(c);
    check(WakeScheduler.briefingText(c).equals("new synthetic line"),"replacement briefing overwritten");
  }
  // Invoke the actual private writer for both base (untagged) and revised
  // signatures so the same fixture can demonstrate the pre-fix failure.
  static boolean writeLine(Context c,long session,String text){
    try{
      java.lang.reflect.Method m;
      try{
        m=WakeScheduler.class.getDeclaredMethod("storeBriefing",Context.class,long.class,String.class);
        return (Boolean)m.invoke(null,c,session,text);
      }catch(NoSuchMethodException old){
        m=WakeScheduler.class.getDeclaredMethod("storeBriefing",Context.class,String.class);
        return (Boolean)m.invoke(null,c,text);
      }
    }catch(ReflectiveOperationException e){throw new AssertionError(e);}
  }
  static boolean clearLine(Context c,long session){
    try{
      java.lang.reflect.Method m;
      try{
        m=WakeScheduler.class.getDeclaredMethod("clearBriefing",Context.class,long.class);
        return (Boolean)m.invoke(null,c,session);
      }catch(NoSuchMethodException old){
        m=WakeScheduler.class.getDeclaredMethod("clearBriefing",Context.class);
        return (Boolean)m.invoke(null,c);
      }
    }catch(ReflectiveOperationException e){throw new AssertionError(e);}
  }
  static String readFor(Context c,long session){
    try{
      java.lang.reflect.Method m;
      try{
        m=WakeScheduler.class.getDeclaredMethod("briefingText",Context.class,Long.class);
        return (String)m.invoke(null,c,session);
      }catch(NoSuchMethodException old){
        return WakeScheduler.briefingText(c);
      }
    }catch(ReflectiveOperationException e){throw new AssertionError(e);}
  }
  static void replacementDuringMigration(){
    Context c=fixture();
    // Hook after copy verification, immediately before the private writer.
    c.privateLookupHook=()->{
      replacement(c,true);
      c.device.edit().putBoolean("migrated",true).commit();
      c.privateLine.edit().putString("briefing","new synthetic line")
        .putLong("briefingSession",200).commit();
    };
    WakeScheduler.prefs(c);
    check(c.device.getLong("sessionId",0)==200,"replacement lost");
    check(WakeScheduler.briefingText(c).equals("new synthetic line"),"migration clobbered newer private line");
    check(!writeLine(c,100,"old synthetic line"),"stale write accepted");
    check(!clearLine(c,100),"stale clear accepted");
    check(readFor(c,100).isEmpty(),"stale WakeService could read replacement");
    check(readFor(c,200).equals("new synthetic line"),"current service lost its own line");
  }
  static void setReadBoundary(){
    Context c=fixture();
    WakeScheduler.prefs(c);
    check(WakeScheduler.briefingText(c).equals("synthetic old line"),"old plan couldn't read its own line");
    // Production set() commits the new session and migrated flag before
    // writing the separate credential-protected private preferences.
    replacement(c,true);
    c.device.edit().putBoolean("migrated",true).commit();
    c.device.reboot(); c.privateLine.reboot();
    check(WakeScheduler.briefingText(c).isEmpty(),"replacement read old durable line before new private write");
    c.privateLine.failKey="briefing"; c.privateLine.failOnce=true;
    check(!writeLine(c,200,"new synthetic line"),"fixture did not fail private write");
    c.privateLine.failRemovalOnce=true;
    check(!clearLine(c,200),"fixture did not fail private clear");
    c.device.reboot(); c.privateLine.reboot();
    check(WakeScheduler.briefingText(c).isEmpty(),"old durable line returned after failed write+clear+restart");
    check(writeLine(c,200,"new synthetic line"),"new tagged line save failed");
    check(WakeScheduler.briefingText(c).equals("new synthetic line"),"new session unable to read own saved line");
    c.device.edit().putBoolean("active",false).putLong("sessionId",300).commit();
    c.device.reboot(); c.privateLine.reboot();
    check(WakeScheduler.briefingText(c).isEmpty(),"cancelled session read stale line");
  }
  static void untaggedLine(){
    Context c=fixture(); replacement(c,true);
    c.device.edit().putBoolean("migrated",true).commit();
    c.privateLine.edit().putString("briefing","unknown ownership").commit();
    check(WakeScheduler.briefingText(c).isEmpty(),"untagged private line allowed");
  }
  static void cachedMarker(){
    Context c=fixture();
    c.device.memory.put("migrated",true);
    WakeScheduler.prefs(c);
    check(c.legacy.disk.containsKey("active"),"cached marker destroyed durable legacy");
  }
  static void copyFailure(){
    Context c=fixture();
    c.device.failKey="wakeAt"; c.device.failOnce=true;
    WakeScheduler.prefs(c);
    check(c.legacy.contains("active"),"failed copy lost source");
    check(WakeScheduler.briefingText(c).isEmpty(),"briefing written before durable copy");
    WakeScheduler.prefs(c);
    check(c.device.getBoolean("migrated",false),"copy retry not completed");
  }
  static void locked(){
    Context c=fixture(); c.users.unlocked=false;
    WakeScheduler.prefs(c);
    check(c.credentialReads==0,"locked boot touched legacy");
  }
  public static void main(String[]args){
    int failed=0;
    Runnable[] cases={WakeMigrationCheck::markerFailure,WakeMigrationCheck::adoption,
      WakeMigrationCheck::cachedMarker,WakeMigrationCheck::copyFailure,WakeMigrationCheck::locked,
      WakeMigrationCheck::setReadBoundary,WakeMigrationCheck::untaggedLine,
      WakeMigrationCheck::replacementDuringMigration};
    String[] names={"markerFailure","adoption","cachedMarker","copyFailure","locked",
      "setReadBoundary","untaggedLine","replacementDuringMigration"};
    for(int i=0;i<cases.length;i++){
      try{cases[i].run();System.out.println("PASS "+names[i]);}
      catch(AssertionError e){failed++;System.out.println("FAIL "+names[i]+": "+e.getMessage());}
    }
    if(failed>0)throw new AssertionError(failed+" failed");
  }
}
"""
harness = harness.replace("LADDER_METHODS", ladder).replace("STORAGE_METHODS", storage)
with tempfile.TemporaryDirectory() as tmp:
    file = pathlib.Path(tmp) / "WakeMigrationCheck.java"
    file.write_text(harness)
    subprocess.run(["java", str(file)], check=True)
