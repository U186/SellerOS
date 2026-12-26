import os,tempfile,unittest,io
temp=tempfile.TemporaryDirectory()
os.environ['SELLEROS_HOME']=temp.name
from server import app,token,sections,columns,ai,load_workbook,Workbook,zipfile,runjob
from PIL import Image
from unittest.mock import patch

import atexit
from server import db
atexit.register(db.close)
class Studio(unittest.TestCase):
    client=app.test_client()
    def api(self,op,expected=200,file=None,**data):
        import json
        payload=dict(op=op,**data)
        kw={'json':payload} if not file else {'data':{'data':json.dumps(payload),'file':(io.BytesIO(file),'upload.jpg')}}
        r=self.client.post('/api',base_url='http://127.0.0.1:5179',headers={'Authorization':'Bearer '+token},**kw)
        self.assertEqual(r.status_code,expected,r.data[:240])
        return r.json if r.is_json else r.data
    def test_catalogue(self):
        self.assertEqual(self.client.post('/api',base_url='http://127.0.0.1:5179').status_code,401)
        self.api('brand',Brand='Clay')
        p=self.api('new')
        def ref():return dict(id=p['id'],rev=p['rev'])
        facts={'Brand':'Clay','Product name':'Diya','Category':'Decor','SKU':'A-1','Quantity':'2','Package contents':'2 diyas','Intended use':'Decor','Material':'Clay','Dimensions':'5 cm','Finish':'Matte'}
        listing=dict(zip(sections,['Clay Diya',*[f'Example feature number {i}' for i in range(5)],'Clay diya description','diya lamps','Matte']))
        p=self.api('save',**ref(),facts=facts,listing=listing)
        self.api('save',expected=400,id=p['id'],rev=0,facts=facts,listing={})
        q=self.api('new',copy=p['id'])
        self.api('save',expected=409,id=q['id'],rev=q['rev'],facts=facts,listing={})
        self.api('save',id=q['id'],rev=q['rev'],facts=dict(facts,Brand='Other'),listing={})
        self.assertEqual(len(self.api('state')['products']),2)
        buf=io.BytesIO()
        Image.new('RGB',(100,100),'red').save(buf,'PNG')
        p=self.api('reference',**ref(),file=buf.getvalue())
        self.api('queue',**ref(),tasks=[{'kind':'Analyse'}])
        with patch.object(ai,'chat',return_value={'observed':'Red','questions':[]}):runjob()
        p=next(x for x in self.api('state')['products'] if x['id']==p['id'])
        self.assertEqual(p['analysis']['observed'],'Red')
        p=self.api('approve',**ref())
        self.api('save',expected=400,**ref(),facts=facts,listing={})
        self.assertNotIn('exports',p)
        opts=dict(ids=[p['id']],revs={p['id']:p['rev']},cols=columns)
        x=load_workbook(io.BytesIO(self.api('export',format='xlsx',**opts))).active
        self.assertEqual((x.max_column,x.max_row,x['C2'].value,x['F2'].value),(37,2,'A-1','Clay Diya'))
        self.assertIn(b'A-1',self.api('export',format='csv',**opts))
        self.assertTrue(zipfile.is_zipfile(io.BytesIO(self.api('backup'))))
        self.api('settings',count=1)
        self.api('queue',**ref(),tasks=[dict(kind='Photo',slot=0,prompt='Main')])
        with patch.object(ai,'draw',return_value=buf.getvalue()),patch.object(ai,'chat',return_value={'consistent':True}):runjob()
        p=next(x for x in self.api('state')['products'] if x['id']==p['id'])
        p=self.api('image',**ref(),ids=[p['images'][0]['id']],status='Approved')
        book=Workbook()
        book.active.append(['SKU','Title'])
        book.create_sheet('Guide')
        raw=io.BytesIO()
        book.save(raw)
        from catalogue import export
        data=export([{'SKU':'A-1','Product Title':'Clay Diya'}],dict(cols=columns,format='template',sheet='Sheet',header=1,start=2,mapping=['SKU','Product Title'],required=[0]),raw.getvalue())
        self.assertEqual(load_workbook(io.BytesIO(data))['Sheet']['A2'].value,'A-1')
if __name__=='__main__':unittest.main()


