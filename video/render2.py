import sys,time,subprocess,base64,os
from playwright.sync_api import sync_playwright
mode=sys.argv[1]; fps=30; N=552
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':1920,'height':1080}); pg.on('pageerror',lambda e:print('ERR',str(e)[:300]))
    pg.goto('http://localhost:8765/magia.html'); pg.evaluate('ready'); pg.wait_for_timeout(4000)
    if mode=='test':
        for i in range(0,N,3):
            pg.evaluate(f"frame({i/fps})")
            if i%30==15 or i in(405,): pg.screenshot(path=f't{i:03d}.jpg',type='jpeg',quality=85)
    else:
        ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-framerate',str(fps),'-i','-','-c:v','libx264','-crf','17','-preset','slow','-pix_fmt','yuv420p','-movflags','+faststart','tmp2.mp4'],stdin=subprocess.PIPE)
        t=time.time()
        for i in range(N):
            d=pg.evaluate(f"(frame({i/fps}),document.getElementById('o').toDataURL('image/jpeg',.95))")
            ff.stdin.write(base64.b64decode(d.split(',')[1]))
            if i%60==0: print(i,round(time.time()-t),flush=True)
        ff.stdin.close(); assert ff.wait()==0; os.rename('tmp2.mp4','magia.mp4'); print('listo')
    b.close()
