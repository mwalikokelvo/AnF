import {normalizeExtractedText} from '../../shared/domain/reader-data';
import {parseDocument,receiptLine,parsedHash,documentExt,type ParsedDocument} from '../../shared/domain/document-intake';
// Android devices and emulator images can retain older system WebView versions.
import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist/legacy/build/pdf.mjs';
GlobalWorkerOptions.workerSrc='/pdf.worker.mjs';
const LIMIT=2_000_000;

/**
 * Read a file on-device and return its receipt (format, title, author,
 * pages/chapters/duration/dimensions). PDF keeps pdf.js (metadata
 * included); every other approved format — MOBI/AZW3/PRC, TXT, EPUB,
 * RTF, FB2, DOCX, ODT, HTML, Markdown, CBZ, DjVu, ZIP, audio and
 * images — uses the shared local parser, so receipts name the real
 * format. Nothing is uploaded. Image OCR and audio transcription are
 * not claimed here: receipts carry preview/metadata only.
 */
export async function readDocumentReceipt(file:File,progress:(s:string)=>void):Promise<ParsedDocument>{
  const ext=documentExt(file.name);
  const cap=['m4b','mp3','m4a','ogg','opus','wav','flac'].includes(ext)?200*1024*1024:50*1024*1024;
  if(file.size>cap)throw Error('Choose a file under '+(cap/1024/1024)+' MB.');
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
        if(text)chapters.push({title:'Page '+i,text:normalizeExtractedText(text)});}
      if(!chapters.length)throw Error('This PDF needs OCR. This Android edition reads selectable PDF text.');
      const text=chapters.map(c=>'## '+c.title+'\n\n'+c.text).join('\n\n');
      return{format:'PDF',fileName:file.name,byteSize:file.size,contentHash:parsedHash(data,text),
        title:title||file.name.replace(/\.[^.]+$/,''),authors,pageCount:pdf.numPages,chapters,text,chars:text.length};
    }finally{await pdf.destroy();}
  }
  progress('Reading '+file.name+' locally…');
  return parseDocument(file.name,data,progress);
}

export async function readDocument(file:File,progress:(s:string)=>void):Promise<string>{
  const doc=await readDocumentReceipt(file,progress);
  progress(receiptLine(doc));
  return doc.text;
}
