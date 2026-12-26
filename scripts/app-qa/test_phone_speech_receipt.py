"""Run the actual private speech bridge method on a fake UI queue (Java 11+).
No Android, real TTS service, audio, model or network is used.
"""
import pathlib
import subprocess
import sys
import tempfile

root = pathlib.Path(__file__).resolve().parents[2]
activity = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / "android/java/com/coucou/workspace/MainActivity.java"
source = activity.read_text()
rules = activity.with_name("PhoneBrainRules.java").read_text()
section = source[source.index("    private boolean isLocalInstalled("):
                 source.index("    @JavascriptInterface public void haptic()")]
rule = rules[rules.index("  public static boolean isLocalInstalledVoice("):
             rules.index("  static byte[] utf8(")]
harness = r'''
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
class PhoneSpeechReceiptCheck {
  @interface JavascriptInterface {}
  static class android {
    static class os { static class SystemClock {
      static long now; static long elapsedRealtime(){return now;}
    }}
    static class speech {static class tts {static class Voice {
      String name="local"; boolean network; Set<String> features=new HashSet<>();
      public String getName(){return name;}
      public boolean isNetworkConnectionRequired(){return network;}
      public Set<String> getFeatures(){return features;}
      public Locale getLocale(){return Locale.US;}
    }}}
  }
  static class TextToSpeech {
    static final int SUCCESS=0, ERROR=-1, QUEUE_ADD=1;
    android.speech.tts.Voice chosen=new android.speech.tts.Voice(), active=chosen;
    boolean setVoiceError, speakError, thrown, wrongVoice, rateError;
    int calls;
    Set<android.speech.tts.Voice> getVoices(){return Set.of(chosen);}
    android.speech.tts.Voice getVoice(){return active;}
    int setVoice(android.speech.tts.Voice voice){
      if(setVoiceError)return ERROR;
      if(wrongVoice){active=new android.speech.tts.Voice();active.network=true;}else active=voice;
      return SUCCESS;
    }
    int setSpeechRate(float v){return rateError?ERROR:SUCCESS;}
    int setPitch(float v){return SUCCESS;}
    int speak(String t,int q,Object p,String id){
      calls++; if(thrown)throw new RuntimeException("synthetic");
      return speakError?ERROR:SUCCESS;
    }
  }
  static class PhoneBrainRules {
    static final String VOICE_NOT_INSTALLED="notInstalled";
    RULE
  }
  static class FakeBridge {
    boolean closing, speechReady=true, tokenValid=true;
    AtomicLong speechEpoch=new AtomicLong();
    TextToSpeech speech=new TextToSpeech();
    List<Runnable> ui=new ArrayList<>();
    String receipt, id;
    boolean brainTokenOk(String t){return tokenValid && "synthetic".equals(t);}
    void runOnUiThread(Runnable work){ui.add(work);}
    void brainSpeechResult(String id,boolean accepted){this.id=id;receipt=String.valueOf(accepted);}
    BRIDGE
    void invoke() throws Exception {
      try {getClass().getDeclaredMethod("speakQueued",String.class,String.class,String.class,float.class,String.class,float.class)
          .invoke(this,"123","synthetic line","synthetic",1f,"local",1f);}
      catch(NoSuchMethodException old){
        Object result=getClass().getDeclaredMethod("speakQueued",String.class,String.class,float.class,String.class,float.class)
          .invoke(this,"synthetic line","synthetic",1f,"local",1f);
        receipt=String.valueOf(result);
      }
    }
    void drain(){for(Runnable r:ui)r.run();ui.clear();}
  }
  static void check(boolean ok,String message){if(!ok)throw new AssertionError(message);}
  static void verify(String name, java.util.function.Consumer<FakeBridge> before,
      java.util.function.Consumer<FakeBridge> after, boolean accepted,int calls) throws Exception {
    android.os.SystemClock.now=1000;
    FakeBridge b=new FakeBridge();before.accept(b);b.invoke();
    check(b.receipt==null,name+" returned before the UI accepts");
    after.accept(b);b.drain();
    check(String.valueOf(accepted).equals(b.receipt),name+" incorrect receipt "+b.receipt);
    check("123".equals(b.id),name+" wrong receipt id");
    check(b.speech.calls==calls,name+" wrong speak calls "+b.speech.calls);
    System.out.println("PASS "+name);
  }
  public static void main(String[] args)throws Exception{
    verify("accept", b->{},b->{},true,1);
    verify("network", b->b.speech.chosen.network=true,b->{},false,0);
    verify("network metadata contradiction", b->b.speech.chosen.features.add("networkTts"),b->{},false,0);
    verify("uninstalled", b->b.speech.chosen.features.add("notInstalled"),b->{},false,0);
    verify("missing named voice", b->b.speech.chosen.name="other",b->{},false,0);
    verify("setVoice ERROR", b->b.speech.setVoiceError=true,b->{},false,0);
    verify("actual active voice changed", b->b.speech.wrongVoice=true,b->{},false,0);
    verify("rate ERROR", b->b.speech.rateError=true,b->{},false,0);
    verify("speak ERROR", b->b.speech.speakError=true,b->{},false,1);
    verify("speak exception", b->b.speech.thrown=true,b->{},false,1);
    FakeBridge closing=new FakeBridge();closing.invoke();closing.closing=true;closing.drain();
    check(closing.receipt==null&&closing.speech.calls==0,"closing delivered a receipt or spoke");
    System.out.println("PASS closing between bridge and UI");
    for(boolean initiallyValid:new boolean[]{true,false}){
      FakeBridge b=new FakeBridge();b.tokenValid=initiallyValid;b.invoke();
      if(!initiallyValid)check(b.ui.isEmpty(),"invalid token posted UI work");
      b.tokenValid=false;b.drain();
      check(b.receipt==null&&b.speech.calls==0,"invalid/stale token settled a receipt or spoke");
      System.out.println("PASS "+(initiallyValid?"token invalidated":"invalid token upfront"));
    }
    verify("stop invalidates pending dispatch", b->{},b->b.speechEpoch.incrementAndGet(),false,0);
    verify("expired dispatch", b->{},b->android.os.SystemClock.now=7000,false,0);
  }
}
'''
with tempfile.TemporaryDirectory() as tmp:
    test = pathlib.Path(tmp) / "PhoneSpeechReceiptCheck.java"
    test.write_text(harness.replace("RULE", rule).replace("BRIDGE", section))
    subprocess.run(["java", str(test)], check=True)
