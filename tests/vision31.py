import sys,json,unittest,threading,os,base64
import http.client as httpmod
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import Start31 as V
obj={"name":"蜂巢形橡皮擦","color":"浅黄","match":True,"bbox_2d":[20,45,900,925],"score":.95}
def result(d=obj):
    return json.dumps({"choices":[{"message":{"content":json.dumps({"objects":[d],"scene":"示例"},ensure_ascii=False)}}]}).encode()
class Test(unittest.TestCase):
    def test_result(self):
        self.assertEqual(V.parse(result())["objects"][0]["name"],obj["name"])
        self.assertNotIn("command",V.parse(result(dict(obj,command="开车")))["objects"][0])
        for change in [dict(bbox_2d=[1,2,1000,45]),dict(bbox_2d=[1,2,1,2]),dict(match="yes"),dict(score=float("nan")),dict(score=2)]:
            self.assertRaises(ValueError,V.parse,result(dict(obj,**change)))
    def test_http(self):
        http=V.server.LabServer(("127.0.0.1",0),V.Desk)
        thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start()
        path="/api/vision31"
        def call(data=None,suffix="",ok=True):
            c=httpmod.HTTPConnection("127.0.0.1",http.server_port,timeout=5)
            c.request("GET" if data is None else "POST",path+suffix,None if data is None else json.dumps(data),{"Content-Type":"application/json","Origin":"http://127.0.0.1:"+str(http.server_port) if ok else "https://other.invalid"})
            response=c.getresponse();body=json.loads(response.read());c.close()
            self.assertNotIn(secret,json.dumps(body))
            return response.status,body
        secret="unit-test-only"
        req={"query":"蜂巢形橡皮擦","image":"data:image/jpeg;base64,"+base64.b64encode(b"\xff\xd8\xff\x00\xff\xd9").decode()}
        try:
            with patch.dict(os.environ,{},clear=True),patch.object(V,"CONFIG",Path("tmp/does-not-exist-vision31")),patch.object(V.server,"cloud",return_value=result()) as upstream:
                self.assertEqual(call(req)[0],409)
                self.assertEqual(call({"key":secret},"/session",False)[0],403)
                self.assertEqual(call({"key":secret,"workspace":"foo.invalid"},"/session")[0],422)
                self.assertEqual(call({"key":secret,"workspace":"test-id"},"/session")[0],200)
                self.assertEqual(call()[1]["host"],"test-id.cn-beijing.maas.aliyuncs.com")
                self.assertEqual(call(dict(req,image="https://other.invalid"))[0],422)
                self.assertEqual(call(req)[0],200)
                self.assertEqual(upstream.call_count,1)
                self.assertEqual(upstream.call_args.args[1],"/chat/completions")
                self.assertEqual(upstream.call_args.args[2]["messages"][1]["content"][0]["image_url"]["url"],req["image"])
                upstream.side_effect=TimeoutError()
                self.assertEqual(call(req)[0],504)
                self.assertFalse(call({"key":""},"/session")[1]["ready"])
        finally:
            V.session.clear();http.shutdown();http.server_close();thread.join()
if __name__=="__main__":unittest.main()
