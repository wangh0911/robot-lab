from pathlib import Path
import json
base=Path(__file__).resolve().parents[2]
(base/'web/table31.mjs').write_text('export default '+json.dumps((base/'docs/SIM31/cycles.csv').read_text('utf-8-sig'),ensure_ascii=False),'utf8')
