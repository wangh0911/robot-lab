"""Run with project venv. Transcribe the editor's rendered narration locally for subtitle anchors."""
from pathlib import Path
import wave,json,subprocess,sys
from vosk import Model,KaldiRecognizer,SetLogLevel
SetLogLevel(-1)
root=Path("tmp/film")
model=Model("models/vosk-model-small-cn-0.22")
with wave.open(str(next(Path('output/XiaoliFilm').glob('*.wav')))) as src:
 for n in range(1,50):
  block=src.readframes(44100*25)
  target=root/f'asr{n}.json'
  if target.exists():continue
  data=subprocess.run([sys.argv[1],'-v','error','-f','s16le','-ar','44100','-ac','2','-i','-','-ar','16000','-ac','1','-t','19','-f','s16le','-'],input=block,stdout=subprocess.PIPE,check=True).stdout
  rec=KaldiRecognizer(model,16000)
  rec.SetWords(True)
  rec.AcceptWaveform(data)
  result=json.loads(rec.FinalResult())
  target.write_text(json.dumps(result,ensure_ascii=False),encoding='utf8')
  print(n,result['text'].replace(' ',''),flush=True)
