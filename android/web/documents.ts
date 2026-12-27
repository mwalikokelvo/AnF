import {unzipSync,strFromU8} from 'fflate';
import {normalizeExtractedText} from '../../shared/domain/reader-data';
import {parseDocument,receiptLine,contentHash,documentExt,type ParsedDocument} from '../../shared/domain/document-intake';
// Android devices and emulator images can retain older system WebView versions.
import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist/legacy/build/pdf.mjs';
GlobalWorkerOptions.workerSrc='/pdf.worker.mjs';
const LIMIT=2_000_000;
function xml(text:string){const d=new DOMParser().parseFromString(text,'application/xml');if(d.querySelector('parsererror')||d.doctype)throw Error('Invalid or unsupported document XML.');return d;}
function tags(d:Document,name:string){return Array.from(d.getElementsByTagNameNS('*',name));}

/**
 * Read a document on-device and return its receipt (title, author, pages
 * or chapters, characters). PDF keeps pdf.js (metadata included); MOBI,
 * TXT, EPUB, RTF and FB2 use the shared local parser; DOCX keeps the
 * bounded archive reader. Nothing is uploaded.
 */
export async function readDocumentReceipt(file:File,progress:(s:string)=>void):Promise<ParsedDocument>{
  if(file.size>50*1024*1024)throw Error('Choose a file under 50 MB.');
  const ext=documentExt(file.name);
  const data=new Uint8Array(await file.arrayBuffer());
  if(ext==='pdf'){
    const loading=getDocument({data,isEvalSupported:false,disableFontFace:true,cMapUrl:'/cmaps/',cMapPacked:true,standardFontDataUrl:'/standard_fonts/',wasmUrl:'/wasm/'});const pdf=await loading.promise;
    try{
      if(pdf.numPages>600)throw Error('PDFs support up to 600 pages.');
      let title='',authors:string[]=[];
      try{const meta=await pdf.getMetadata();const info=meta?.info as {Title?:string;Author?:string}|undefined;
        title=(info?.Title||'').trim();if(info?.Author)authors=[info.Author.trim()].filter(Boolean);}catch{/* metadata is a bonus */}
      const chapters:{title:string;text:string}[]=[];let total=0;
      for(let i=1;i<=pdf.numPages;i++){progress(`Reading page ${i} of ${pdf.numPages}…`);const page=await pdf.getPage(i);const content=await page.getTextContent();
        const text=content.items.map((x:any)=>x.str||'').join(' ').trim();page.cleanup();
        total+=text.length;if(total>LIMIT)throw Error('Extracted text exceeds 2 MB. Split the document.');
        if(text)chapters.push({title:'Page '+i,text});}
      if(!chapters.length)throw Error('This PDF needs OCR. This Android edition reads selectable PDF text.');
      const text=chapters.map(c=>'## '+c.title+'\n\n'+c.text).join('\n\n');
      return{format:'PDF',fileName:file.name,byteSize:file.size,contentHash:contentHash(data),
        title:title||file.name.replace(/\.[^.]+$/,''),authors,pageCount:pdf.numPages,chapters,text,chars:text.length};
    }finally{await pdf.destroy();}
  }
  if(ext==='docx'){
    let total=0;const files=unzipSync(data,{filter:e=>{if(!/\.xml$/i.test(e.name))return false;total+=e.originalSize;if(e.originalSize>LIMIT||total>16_000_000)throw Error('This archive expands beyond the document limit.');return true;}});
    if(!files['word/document.xml'])throw Error('Document section missing: word/document.xml');
    const d=xml(strFromU8(files['word/document.xml']));
    const text=tags(d,'p').map(p=>normalizeExtractedText(Array.from(p.getElementsByTagNameNS('*','t')).map(t=>t.textContent).join(''))).filter(Boolean).join('\n\n');
    if(!text.trim())throw Error('No readable text found.');
    return{format:'TXT',fileName:file.name,byteSize:file.size,contentHash:contentHash(data),
      title:file.name.replace(/\.[^.]+$/,''),authors:[],chapters:[{title:'Main',text}],text,chars:text.length};
  }
  progress('Reading '+file.name+' locally…');
  return parseDocument(file.name,data,progress);
}

export async function readDocument(file:File,progress:(s:string)=>void):Promise<string>{
  const doc=await readDocumentReceipt(file,progress);
  progress(receiptLine(doc));
  return doc.text;
}
