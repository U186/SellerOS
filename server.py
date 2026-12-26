import os, time, json, secrets, threading, sqlite3, webbrowser, io, zipfile, logging
from pathlib import Path
from datetime import datetime, timezone
from cryptography.fernet import Fernet
from flask import Flask, request, send_file, jsonify, redirect, abort
from catalogue import *
import services as ai

base=Path(__file__).resolve().parent
home=Path(os.getenv('SELLEROS_HOME',Path.home()/'Documents'/'SellerOS-Data'))
home.mkdir(parents=True,exist_ok=True)
photos=home/'photos'
photos.mkdir(exist_ok=True)
keyfile=home/'vault.key'
if not keyfile.exists():keyfile.write_bytes(Fernet.generate_key())
cipher=Fernet(keyfile.read_bytes())
lock=threading.RLock()
db=sqlite3.connect(home/'studio.db',check_same_thread=False)
db.executescript("""
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS records(t TEXT,id TEXT,data TEXT,PRIMARY KEY(t,id));
CREATE UNIQUE INDEX IF NOT EXISTS sku ON records(json_extract(data,'$.scope')) WHERE t='product';
CREATE TABLE IF NOT EXISTS activity(n INTEGER PRIMARY KEY,stamp TEXT,detail TEXT);
PRAGMA user_version=1;
""")
def uid():return secrets.token_hex(16)
def now():return datetime.now(timezone.utc).isoformat(timespec='seconds')
def log(s):db.execute('insert into activity(stamp,detail) values(?,?)',(now(),s))
def read(t,i='1',default=None):
    a=db.execute('select data from records where t=? and id=?',(t,i)).fetchone()
    if a:return json.loads(a[0])
    if default is None:raise ValueError('Record unavailable')
    return default
def put(t,p,i=None):
    db.execute('insert into records values(?,?,?) on conflict(t,id) do update set data=excluded.data',(t,i or p.get('id','1'),json.dumps(p)))
def allof(t):
    return [json.loads(r[0]) for r in db.execute('select data from records where t=? order by rowid desc',(t,))]
def require(ok,msg):
    if not ok:raise ValueError(msg)
def config():return read('settings')
def vault():return json.loads(cipher.decrypt(read('vault',default={'v':cipher.encrypt(b'{}').decode()})['v']))
def seal(d):put('vault',{'v':cipher.encrypt(json.dumps(d).encode()).decode()})
private_prompt=base/'prompt.txt'
master=private_prompt.read_text(encoding='utf8') if private_prompt.exists() else 'Write original, factual Amazon India product copy in natural English. Use confirmed information only. Ask questions for missing details. Include five distinct useful bullets and relevant search terms. Respect category limits.'
with db:
    if not read('settings',default={}):
        c=dict(prompts=[master],count=10,quality='medium',resolution='1024x1024',auto=False,limit=0,rules={},presets={},market='Amazon.in')
        for k in ['text','vision','image']:
            c[k+'Base']=os.getenv(k.upper()+'_BASE','https://api.openai.com/v1')
            c[k+'Model']=os.getenv(k.upper()+'_MODEL','gpt-image-1' if k=='image' else 'gpt-4.1-mini')
            c[k+'Cost']=0
        put('settings',c)
    keys=vault()
    for k in ['text','vision','image','app','secret']:
        if os.getenv('SELLEROS_'+k.upper()):keys[k]=os.environ['SELLEROS_'+k.upper()]
    seal(keys)
    for j in allof('job'):
        if j['state']=='Running':put('job',dict(j,state='Failed',error='Interrupted. Review before retrying.'))

def save(p):
    f=p['facts']
    p['scope']=json.dumps([f.get(k,'').strip().casefold() for k in ('Brand','SKU')]+[p['market']]) if f.get('SKU') else None
    p['updated']=now()
    p['rev']+=1
    put('product',p)
def snapshot(p):
    if p['listing']:put('history',dict(pid=p['id'],listing=p['listing'],version=p.get('version'),date=now()),uid())
def queue(p,kind,**kw):
    require(kind in ['Analyse','Generate','Photo','Research','Plan','Upload'],'Invalid task')
    if kind in ['Generate','Research','Plan','Photo']:require(not missing(p,config()),'Complete the required information first')
    if kind in ['Analyse','Plan','Photo']:require(p['refs'],'Upload a reference photo')
    if kind=='Generate':require(not p.get('approved'),'Unlock the listing first')
    if kind=='Photo':require(0<=kw['slot']<10 and kw['prompt'].strip(),'Select a planned image')
    j=dict(kw,id=uid(),pid=p['id'],kind=kind,state='Queued',date=now(),label=p['facts'].get('SKU','Draft'),generation=p.get('generation',0))
    put('job',j)
    log(kind+' queued · '+j['label'])
def meter(role):
    with lock,db:
        c=config()
        m=now()[:7]
        u=read('usage',m,{})
        require(not c['limit'] or u.get('calls',0)<c['limit'],'Monthly request limit reached')
        u[role]=u.get(role,0)+1
        u['calls']=u.get('calls',0)+1
        u['estimate']=u.get('estimate',0)+float(c[role+'Cost'])
        put('usage',u,m)
def asset(raw):
    i=uid()
    (photos/i).write_bytes(raw)
    return i
def runjob():
    with lock,db:
        found=db.execute("select data from records where t='job' and json_extract(data,'$.state')='Queued' order by rowid limit 1").fetchone()
        if not found:return False
        j=json.loads(found[0])
        j['state']='Running'
        put('job',j)
        p=read('product',j['pid'])
        c,keys=config(),vault()
        brand=read('brand',p['facts'].get('Brand',''),{})
    try:
        kind=j['kind']
        def guard(p):
            require(not p.get('archived') and j['generation']==p.get('generation',0),'Inputs changed. Retry with current details.')
            if kind=='Generate':require(not p.get('approved'),'Listing locked')
            if kind=='Upload':require(any(i['id']==j['image'] and i['status']=='Approved' for i in p['images']),'Approval changed')
        guard(p)
        if kind=='Upload':
            require(keys.get('refresh'),'Connect Dropbox')
            item=next(i for i in p['images'] if i['id']==j['image'])
            result=ai.upload(keys,p,item,(photos/item['id']).read_bytes())
        else:result=ai.work(j,p,c,keys,[(photos/i).read_bytes() for i in p['refs'][:4]],brand,meter)
        with lock,db:
            if read('job',j['id'])['state']=='Cancelled':return True
            p=read('product',j['pid'])
            guard(p)
            if kind=='Upload':
                next(i for i in p['images'] if i['id']==j['image'])['url'],p['folder']=result
            elif kind=='Photo':
                raw,review=result
                p['images'].insert(0,dict(id=asset(raw),slot=j['slot'],prompt=j['prompt'],status='Review',review=review))
            else:
                if 'listing' in result:
                    snapshot(p)
                    p['generation']=p.get('generation',0)+1
                p.update(result)
            save(p)
            put('job',dict(j,state='Done'))
            log(kind+' finished · '+j['label'])
    except Exception as e:
        with lock,db:
            if read('job',j['id'])['state']!='Cancelled':
                msg=str(e)[:220] if type(e)==ValueError else type(e).__name__+' '+str(getattr(getattr(e,'response',None),'status_code',''))+' · Check provider, format and credentials'
                put('job',dict(j,state='Failed',error=msg))
                log(kind+' failed · '+j['label']+' · '+msg)
    return True
def worker():
    while True:
        try:
            if not runjob():time.sleep(1)
        except Exception:logging.exception('Worker error');time.sleep(3)
def catalogue():
    products=allof('product')
    c=config()
    counts={}
    for p in products:
        for k,v in p['listing'].items():
            pair=(k,v.strip().casefold())
            counts[pair]=counts.get(pair,0)+1
    duplicates={}
    for (k,v),n in counts.items():
        if n>1:duplicates.setdefault(k,set()).add(v)
    for p in products:
        p['missing']=missing(p,c)
        p['errors'],p['warnings']=check(p,c,duplicates)
        p['status']='Archived' if p.get('archived') else ('Exported' if p.get('exportRev')==p['rev'] else 'Ready for export') if not p['errors'] else 'Approved' if p.get('approved') else 'Awaiting information' if p['missing'] and p['facts'] else 'Awaiting review' if p['listing'] else 'Ready for generation' if not p['missing'] else 'Draft'
    return sorted(products,key=lambda p:p['updated'],reverse=True)
app=Flask(__name__,static_folder=None)
app.config['MAX_CONTENT_LENGTH']=32*1024*1024
local='http://127.0.0.1:5179'
public='https://u186.github.io'
token=uid()
oauth={}
@app.before_request
def protect():
    if request.host!='127.0.0.1:5179' or request.headers.get('Origin',local) not in [local,public]:abort(403)
    if request.method!='OPTIONS' and request.path in ['/api','/photo'] and not secrets.compare_digest(request.headers.get('Authorization',''),'Bearer '+token):abort(401)
@app.after_request
def headers(r):
    r.headers.update({'Access-Control-Allow-Origin':request.headers.get('Origin',local) if request.headers.get('Origin') in [local,public] else local,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Private-Network':'true','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'})
    return r
@app.get('/')
def index():return send_file(base/'index.html')
@app.get('/<name>')
def staticfile(name):
    if name not in ['app.js','style.css']:abort(404)
    return send_file(base/name)
@app.get('/photo')
def photo():
    i=request.args.get('id','')
    if not re.fullmatch('[0-9a-f]{32}',i):abort(400)
    return send_file(photos/i,mimetype='image/jpeg')
@app.get('/callback')
def callback():
    if oauth.pop(request.args.get('state',''),0)<time.time():abort(403)
    with lock,db:
        k=vault()
        k['refresh']=ai.exchange(k,code=request.args['code'],grant_type='authorization_code',redirect_uri=local+'/callback')['refresh_token']
        seal(k)
    return 'Dropbox connected. Close this tab and refresh SellerOS.'
def download(data):return send_file(io.BytesIO(data),mimetype='application/octet-stream',download_name='SellerOS')
@app.post('/api')
def api():
    try:
        d=request.get_json() if request.is_json else json.loads(request.form['data'])
        with lock,db:return dispatch(d)
    except sqlite3.IntegrityError:return jsonify(error='SKU already exists under this brand and marketplace'),409
    except ValueError as e:return jsonify(error=str(e)[:250]),400
    except Exception as e:return jsonify(error=type(e).__name__+' · Check inputs or file format'),400
def dispatch(d):
    op=d['op']
    c=config()
    k=vault()
    if op=='state':
        return jsonify(products=catalogue(),brands=allof('brand'),jobs=allof('job')[:500],settings=c,connected=[a for a in k if k[a]],activity=db.execute('select stamp,detail from activity order by n desc limit 300').fetchall(),usage=read('usage',now()[:7],{}),fields=fields,brandFields=brands,sections=sections,columns=columns,master=master)
    if op=='settings':
        for role in ['image','text','vision']:
            url=d.get(role+'Base',c[role+'Base'])
            require(re.fullmatch(r'https://[a-zA-Z0-9.-]+(?::\d+)?(?:/[\w./-]*)?',url),'Use an HTTPS provider URL')
            if url!=c[role+'Base']:k.pop(role,None)
        for key in c:
            if key in d and key!='prompts':c[key]=d[key]
        require(1<=c['count']<=10 and c['limit']>=0,'Invalid limits')
        require(isinstance(c['rules'],dict),'Rules must be a JSON object')
        for r in c['rules'].values():
            require(isinstance(r,dict) and set(r.get('required',[]))<=set(fields) and all(type(r.get(z,1))==int and r.get(z,1)>0 for z in ['title','bytes','bullet']),'Check category rules')
        for name,v in d.get('keys',{}).items():
            if v and name in ['app','secret','text','image','vision']:
                if name in ['app','secret']:k.pop('refresh',None)
                k[name]=v
        if d.get('disconnect'):k.pop('refresh',None)
        if d.get('prompt'):c['prompts'].append(d['prompt'])
        seal(k)
        put('settings',c)
        log('Settings updated')
        return {}
    if op=='oauth':
        require(k.get('app') and k.get('secret'),'Save Dropbox app credentials first')
        state=uid()
        oauth[state]=time.time()+600
        return dict(url='https://www.dropbox.com/oauth2/authorize?'+ai.urllib.parse.urlencode(dict(client_id=k['app'],response_type='code',token_access_type='offline',state=state,redirect_uri=local+'/callback')))
    if op=='brand':
        b={n:d.get(n,'').strip() for n in brands}
        require(b['Brand'],'Enter brand name')
        if request.files:b['logo']=asset(ai.jpeg(request.files['file'].read()))
        else:b['logo']=read('brand',b['Brand'],{}).get('logo')
        put('brand',b,b['Brand'])
        log('Brand saved · '+b['Brand'])
        return {}
    if op=='backup':
        out=io.BytesIO()
        with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
            z.writestr('studio.db',db.serialize())
            for a in photos.iterdir():z.write(a,'photos/'+a.name)
        return download(out.getvalue())
    if op=='template':
        raw=request.files['file'].read()
        book=template_file(raw)
        code=uid()
        (home/(code+'.xlsx')).write_bytes(raw)
        return dict(code=code,sheets=book.sheetnames)
    if op in ['headers','export']:
        raw=None
        if d.get('format')=='template':
            require(re.fullmatch('[a-f0-9]{32}',d['code']),'Upload a template')
            raw=(home/(d['code']+'.xlsx')).read_bytes()
            if op=='headers':return jsonify([str(v.value or '') for v in template_file(raw)[d['sheet']][int(d['header'])]])
        pp=[p for p in catalogue() if p['id'] in d['ids']]
        require(all(p['rev']==d['revs'][p['id']] for p in pp),'Refresh preview before exporting')
        if raw:
            require(all(not p['errors'] and not p.get('archived') for p in pp),'Resolve readiness errors for marketplace template')
            for p in pp:
                for i in p['images']:
                    if i.get('url') and i['status']=='Approved':ai.verify(i['url'])
        data=export([row(p) for p in pp],d,raw)
        for p in pp:
            original=read('product',p['id'])
            original['exportRev']=p['rev']
            original.setdefault('exports',[]).append([now(),d['format'],p['rev']])
            put('product',original)
        log('Generated '+d['format']+' · '+str(len(pp))+' products')
        return download(data)
    if op=='new':
        p=dict(id=uid(),market=c['market'],created=now(),rev=0,facts={},listing={},images=[],refs=[],signed=[])
        if d.get('copy'):
            p['facts']=read('product',d['copy'])['facts']
            p['facts'].pop('SKU',None)
        save(p)
        log('Draft created')
        return p
    if op=='cancel':
        j=read('job',d['id'])
        require(j['state'] in ['Queued','Running'],'Already finished')
        put('job',dict(j,state='Cancelled'))
        return {}
    p=read('product',d['id'])
    if op=='history':return jsonify([h for h in allof('history') if h['pid']==p['id']])
    require(p['rev']==d['rev'],'Record changed. Reload to review before editing.')
    if op=='queue':
        for item in d['tasks']:
            queue(p,item['kind'],**{n:item[n] for n in ['section','instruction','slot','prompt','image'] if n in item})
        return {}
    if op=='save':
        require(not p.get('approved'),'Unlock approved record first')
        f={a:b.strip() for a,b in d['facts'].items() if a in fields and b.strip()}
        require(all(len(v)<30000 for v in f.values()),'Field too long')
        if f.get('Quantity'):require(f['Quantity'].isdigit() and int(f['Quantity'])>0,'Quantity must be a positive integer')
        if f!=p['facts']:
            require(not any(i['status']=='Approved' for i in p['images']),'Reject approved photos before changing facts')
            p.pop('plan',None)
            p.pop('folder',None)
            p['signed']=[]
        l={a:b for a,b in d['listing'].items() if a in sections and b}
        if l!=p['listing']:
            snapshot(p)
            p['signed']=[a for a in p['signed'] if l.get(a)==p['listing'].get(a)]
        p.update(facts=f,listing=l,answers=d.get('answers',{}),report=d.get('report',''))
        p['generation']=p.get('generation',0)+1
    elif op=='reference':
        require(not p.get('approved'),'Unlock first')
        p['refs']+=[asset(ai.jpeg(a.read())) for a in request.files.getlist('file')]
        p['generation']=p.get('generation',0)+1
        if k.get('vision'):queue(p,'Analyse')
    elif op=='image':
        for i in p['images']:
            if i['id'] not in d['ids']:continue
            if d['status']=='Approved':
                require(i['review'].get('consistent') is True and not missing(p,c),'Resolve the photo flag or missing details first')
                require(not any(x['slot']==i['slot'] and x['id']!=i['id'] and x['status']=='Approved' for x in p['images']),'Reject the previous approved version first')
                if c['auto'] and k.get('refresh'):queue(p,'Upload',image=i['id'])
            i['status']=d['status']
            i.pop('url',None)
    elif op=='sign':
        require(p['listing'].get(d['section']),'Enter content first')
        p['signed']=list(set(p['signed']+[d['section']]))
    elif op=='approve':
        errors=next(a for a in catalogue() if a['id']==p['id'])['errors']
        require(len([a for a in errors if not a.startswith(('Approved images','Listing approval'))])==0,'Fix the listing checks first')
        p.update(approved=True,signed=sections)
    elif op=='unlock':p.update(approved=False,signed=[])
    elif op=='archive':p['archived']=not p.get('archived')
    else:raise ValueError('Unknown operation')
    save(p)
    if op!='save':log(op.title()+' · '+p['facts'].get('SKU','Draft'))
    return p

if __name__=='__main__':
    threading.Thread(target=worker,daemon=True).start()
    print('SellerOS pairing code:',token,flush=True)
    from werkzeug.serving import make_server
    server=make_server('127.0.0.1',5179,app,threaded=True)
    if not os.getenv('NO_BROWSER'):webbrowser.open(local+'/#'+token)
    server.serve_forever()

