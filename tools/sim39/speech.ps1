# Windows PowerShell 5.1 needs a BOM for Chinese source.
param([switch]$TestLoop)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new()
Add-Type -AssemblyName System.Speech
$culture=[Globalization.CultureInfo]::GetCultureInfo('zh-CN')
$engine=[System.Speech.Recognition.SpeechRecognitionEngine]::new($culture)
$choices=[System.Speech.Recognition.Choices]::new()
$choices.Add([string[]]@('全屋建图','整理桌面','跟我走','回客厅','找到充电桩','找到我的茶叶罐','把蓝色方盒送到书房','把绿色圆罐送到客厅','急停','停止','暂停','找到我的茶叶罐然后把它送到书房'))
$b=[System.Speech.Recognition.GrammarBuilder]::new()
$b.Culture=$culture
$b.Append($choices)
$engine.LoadGrammar([System.Speech.Recognition.Grammar]::new($b))
$engine.InitialSilenceTimeout=[TimeSpan]::FromSeconds(5)
try{
 if($TestLoop){
  $synth=[System.Speech.Synthesis.SpeechSynthesizer]::new()
  $synth.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::Female,[System.Speech.Synthesis.VoiceAge]::Adult,0,$culture)
  $out=@()
  foreach($phrase in @('全屋建图','整理桌面','跟我走','找到充电桩','把蓝色方盒送到书房','急停')){
    $wave=[IO.MemoryStream]::new()
    $synth.SetOutputToWaveStream($wave)
    $synth.Speak($phrase)
    $synth.SetOutputToNull()
    $wave.Position=0
    $engine.SetInputToWaveStream($wave)
    $r=$engine.Recognize()
    $out+=@{phrase=$phrase;heard=$r.Text;confidence=$r.Confidence;bytes=$wave.Length}
    $engine.SetInputToNull()
    $wave.Dispose()
  }
  $synth.Dispose()
  ConvertTo-Json -InputObject $out -Compress
 }else{
  $engine.SetInputToDefaultAudioDevice()
  $r=$engine.Recognize([TimeSpan]::FromSeconds(7))
  if(!$r -or $r.Confidence -lt 0.6){throw '请重试'}
  ConvertTo-Json -InputObject @{text=$r.Text;confidence=$r.Confidence} -Compress
 }
}finally{$engine.Dispose()}
