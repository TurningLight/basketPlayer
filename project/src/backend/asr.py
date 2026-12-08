"""Browser PCM -> Qwen streaming ASR relay. Keys never reach browser code."""
import asyncio
import json
import uuid
import ssl
import certifi
import websockets
from fastapi import WebSocket, WebSocketDisconnect
from .config import settings
from .query_engine import ALIASES
from .catalog import PLAYER_METRICS

SPEECH_VOCABULARY={**{name:3 for name in ALIASES},**{name:4 for key,(name,_) in PLAYER_METRICS.items()},'On-Off':4,'BPM':4,'OBPM':4,'DBPM':4,'前二十名':3,'散点图':3,'雷达图':3,'热力图':3,'湖人':3,'勇士':3}

def verified_ssl_context():
    # Match httpx's CA bundle instead of relying on a missing macOS Python CA path.
    return ssl.create_default_context(cafile=certifi.where())

async def relay_asr(browser: WebSocket):
    origin=browser.headers.get('origin')
    host=browser.headers.get('host')
    if origin and origin not in ('http://'+host,'https://'+host):
        await browser.close(code=1008);return
    await browser.accept()
    if not settings.asr:
        await browser.send_json({'type':'error','message':'语音服务尚未配置。请按 docs/API_SETUP.md 填写后端 .env，当前可在分析页输入文字。'})
        await browser.close(code=1008);return
    task_id=uuid.uuid4().hex
    sentences={}
    upstream=None
    async def send_audio():
        total=0
        while True:
            event=await browser.receive()
            if event['type']=='websocket.disconnect':raise WebSocketDisconnect()
            if event.get('bytes') is not None:
                audio=event['bytes'];total+=len(audio)
                if total>16000*2*90:raise ValueError('单次语音最长 90 秒，请分段输入。')
                if len(audio)%2:raise ValueError('音频必须为 16-bit PCM。')
                await upstream.send(audio)
            elif event.get('text'):
                data=json.loads(event['text'])
                if data.get('type')=='finish':
                    await upstream.send(json.dumps({'header':{'action':'finish-task','task_id':task_id,'streaming':'duplex'},'payload':{'input':{}}}))
                    return
    async def receive_results():
        ready=False
        async for raw in upstream:
            data=json.loads(raw);event=data.get('header',{}).get('event')
            if event=='task-started':
                ready=True;await browser.send_json({'type':'ready'})
            elif event=='result-generated':
                output=data.get('payload',{}).get('output',{})
                sentence=output.get('sentence') or output.get('output',{}).get('sentence',{})
                if sentence.get('heartbeat'):continue
                text=sentence.get('text','')
                if sentence.get('sentence_end'):
                    sentences[sentence.get('sentence_id',len(sentences)+1)]=text
                await browser.send_json({'type':'transcript','text':text,'final':bool(sentence.get('sentence_end'))})
            elif event=='task-finished':
                await browser.send_json({'type':'complete','text':''.join(sentences[k] for k in sorted(sentences))})
                return
            elif event=='task-failed':
                code=data.get('header',{}).get('error_code','unknown')
                raise ValueError(f'千问语音任务失败（{code}），请检查模型权限、音频格式和额度。')
        if not ready:raise ValueError('语音连接未能启动，请检查模型与 WebSocket 地址。')
    tasks=[]
    try:
        async with websockets.connect(settings.asr_url,additional_headers={'Authorization':'Bearer '+settings.api_key},ssl=verified_ssl_context(),open_timeout=15,max_size=2**21) as upstream:
            await upstream.send(json.dumps({'header':{'action':'run-task','task_id':task_id,'streaming':'duplex'},'payload':{'task_group':'audio','task':'asr','function':'recognition','model':settings.asr_model,'parameters':{'format':'pcm','sample_rate':16000,'vocabulary':SPEECH_VOCABULARY},'input':{}}}))
            tasks=[asyncio.create_task(send_audio()),asyncio.create_task(receive_results())]
            async with asyncio.timeout(110):
                done,_=await asyncio.wait(tasks,return_when=asyncio.FIRST_COMPLETED)
                for task in done:task.result()
                if tasks[0] in done:
                    await asyncio.wait_for(tasks[1],timeout=20)
    except WebSocketDisconnect:
        pass
    except Exception as error:
        message=str(error) if isinstance(error,ValueError) else '语音连接失败或超时，请检查后端 API 配置和网络后重试。'
        try:await browser.send_json({'type':'error','message':message})
        except (RuntimeError,WebSocketDisconnect):pass
    finally:
        for task in tasks:task.cancel()
        if tasks:await asyncio.gather(*tasks,return_exceptions=True)
        try:await browser.close()
        except (RuntimeError,WebSocketDisconnect):pass
