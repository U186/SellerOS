import csv, io, re, json, zipfile, copy
from openpyxl import Workbook, load_workbook
from openpyxl.styles import PatternFill, Font, Alignment
from openpyxl.utils import get_column_letter

sections=['Title',*[f'Bullet {i}' for i in range(1,6)],'Description','Search terms','Special features']
fields='Brand|Product name|SKU|Parent SKU|Category|Subcategory|Material|Colour|Finish|Design|Dimensions|Weight|Size|Quantity|Package contents|Manufacturer|Country of origin|Intended use|Target audience|MRP|Selling price|Variation|Capacity|Age suitability|Care instructions|Verified certifications|Compatibility|Additional specifications'.split('|')
brands='Brand|Description|Tone|Target audience|Categories|Manufacturer|Country of origin|Packaging|Image styling|Colours|Requirements'.split('|')
columns=['Brand Name','Product Name','SKU','Parent SKU','Category','Product Title',*[f'Bullet Point {i}' for i in range(1,6)],'Product Description','Backend Search Terms','Special Features','Material','Colour','Size','Dimensions','Weight','Quantity','Package Contents','MRP','Selling Price','Main Image URL',*[f'Image URL {i}' for i in range(2,11)],'Dropbox Folder URL','Listing Status','Created Date','Last Updated Date']
keys=fields[:5]+sections+['Material','Colour','Size','Dimensions','Weight','Quantity','Package contents','MRP','Selling price']
def missing(p,c):
    f=p['facts']
    needs=['Brand','Product name','SKU','Category','Quantity','Package contents','Intended use']
    kind=' '.join(f.get(k,'') for k in ['Category','Product name','Subcategory']).lower()
    for pattern,attrs in [('diya|decor|lamp','Material|Dimensions|Finish'),('bottle|feeding','Capacity|Material|Care instructions'),('baby|infant','Age suitability|Verified certifications'),('fashion|clothing|shirt|shoe','Size|Colour|Material'),('kitchen|cookware','Material|Dimensions'),('charger|adapter|cable','Compatibility')]:
        if re.search(pattern,kind): needs+=attrs.split('|')
    needs+=rules(p,c).get('required',[])
    return list(dict.fromkeys([k for k in needs if not f.get(k,'').strip()]+[q for q in p.get('questions',[]) if not p.get('answers',{}).get(q,'').strip()]))
def rules(p,c):
    return c['rules'].get(p['facts'].get('Category',''),{})
def check(p,c,others):
    f,l=p['facts'],p['listing']
    err,warn=[],[]
    r=rules(p,c)
    title=l.get('Title','')
    if missing(p,c):err.append('Missing information')
    if not all(l.get(k,'').strip() for k in sections):err.append('Complete all nine sections')
    if f.get('Brand','').casefold() not in title.casefold():err.append('Include brand in title')
    if len(title)>r.get('title',200):err.append('Title exceeds category limit')
    if len(l.get('Search terms','').encode())>r.get('bytes',249):err.append('Search terms over byte limit')
    bullets=[l.get(k,'').strip().lower() for k in sections[1:6]]
    if any(len(b)>r.get('bullet',1000) for b in bullets):err.append('Bullet too long')
    if len(set(filter(bool,bullets)))<len(list(filter(bool,bullets))):err.append('Repeated bullet')
    if any(0<len(b)<35 for b in bullets):warn.append('Review short bullets')
    if re.search(r'guaranteed|certified|non.toxic|best seller|100%|cures?|clinically|bpa.free',' '.join(l.values()),re.I):warn.append('Verify promotional, certification or safety claims')
    if any(re.search(r'[\U0001F300-\U0001FAFF]',s) for s in l.values()):err.append('Remove decorative emoji')
    for k in sections[:7]:
        if l.get(k,'').strip().casefold() in others.get(k,set()):warn.append('Duplicate '+k)
    if not set(re.findall(r'\w+',f.get('Product name','').lower())) & set(re.findall(r'\w+',title.lower())):warn.append('Check title relevance')
    if not r:warn.append('Using general limits. Verify current category rules.')
    approved={i['slot'] for i in p['images'] if i['status']=='Approved' and i.get('url')}
    if not set(range(c['count']))<=approved:err.append('Approved images with verified Dropbox URLs required')
    if not p.get('approved'):err.append('Listing approval pending')
    return err,warn

def row(p):
    links={i['slot']:i.get('url','') for i in p['images'] if i['status']=='Approved'}
    return dict(zip(columns,[{**p['facts'],**p['listing']}.get(k,'') for k in keys]+[links.get(i,'') for i in range(10)]+[p.get('folder',''),p['status'],p['created'],p['updated']]))
def template_file(raw):
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        if sum(i.file_size for i in z.infolist())>70000000:raise ValueError('Template too large')
    return load_workbook(io.BytesIO(raw),keep_links=False)
def safe(x):
    s=str(x)
    return "'"+s if s.lstrip().startswith(('=','+','-','@')) else s
def export(rows,opt,raw=None):
    cols=opt['cols']
    if not rows or not cols or not set(cols)<=set(columns):raise ValueError('Select rows and columns')
    if opt['format']=='csv':
        out=io.StringIO()
        w=csv.writer(out)
        w.writerow(cols)
        for a in rows:w.writerow([safe(a[k]) for k in cols])
        return out.getvalue().encode('utf-8-sig')
    if raw:
        book=template_file(raw)
        sheet=book[opt['sheet']]
        start=int(opt['start'])
        mapping=opt['mapping']
        if start<=int(opt['header']) or not any(mapping):raise ValueError('Check mapping and first data row')
        for col in opt['required']:
            if any(not a.get(mapping[col]) for a in rows):raise ValueError('Mandatory column missing: '+get_column_letter(col+1))
    else:
        book=Workbook()
        sheet=book.active
        sheet.title='SellerOS'
        sheet.append(cols)
        sheet.freeze_panes='C2'
        sheet.auto_filter.ref=f'A1:{get_column_letter(len(cols))}{len(rows)+1}'
        sheet.row_dimensions[1].height=28
        for cell in sheet[1]:
            cell.fill=PatternFill('solid',fgColor='153C37')
            cell.font=Font(color='FFFFFF',bold=True)
            sheet.column_dimensions[cell.column_letter].width=45 if cell.value in columns[5:14] else 23
        start,mapping=2,cols
    for n,a in enumerate(rows,start):
        for j,k in enumerate(mapping,1):
            if not k:continue
            cell=sheet.cell(n,j)
            if cell.data_type=='f':raise ValueError('Mapping conflicts with formula')
            cell.value=safe(a[k])
            if not raw:cell.alignment=Alignment(wrap_text=True,vertical='top')
    output=io.BytesIO()
    book.save(output)
    return output.getvalue()
