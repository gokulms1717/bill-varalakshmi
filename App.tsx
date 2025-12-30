
import React, { useState, useRef } from 'react';
import { QuotationItem, HeaderData, CustomerData, TaxData } from './types';
import { GoogleGenAI, Type } from "@google/genai";

declare const html2canvas: any;
declare const jspdf: any;

const LEFT_ROW_COUNT = 30;
const RIGHT_ROW_COUNT = 30; // 31 to 60

const PRODUCT_LIBRARY = {
  "Electricals": [
    "40A FP MCB", "32A DP MCB", "16A SP MCB", "Fan Condenser", "Tube Light Set", "LED Bulb 9W", "Modular Switch", "PVC Tape Roll", "Wire 1.5sqmm (Bundle)"
  ],
  "Fittings": [
    "PVC Elbow 1\"", "PVC Tee 1\"", "PVC Coupler 1\"", "FTA 1\"", "MTA 1\"", "Thread Roll", "Taplon Tape", "SS Nail 2\"", "GI Clamp"
  ],
  "Pipes & Tanks": [
    "PVC Pipe 1\" (6kg)", "PVC Pipe 1\" (4kg)", "Water Tank 500L", "Water Tank 1000L", "UPVC Pipe 1\"", "CPVC Pipe 3/4\"", "Flexible Pipe", "Waste Pipe"
  ],
  "Sanitary": [
    "Health Faucet", "Pillar Cock", "Bib Cock", "Wall Mixer", "EWC Closet", "Wash Basin", "Bottle Trap", "Connection Hose"
  ]
};

const App: React.FC = () => {
  const billRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [leftItems, setLeftItems] = useState<(QuotationItem & { amountStr: string })[]>(
    Array(LEFT_ROW_COUNT).fill(null).map(() => ({ particulars: '', qty: '', rate: '', amount: 0, amountStr: '' }))
  );
  const [rightItems, setRightItems] = useState<(QuotationItem & { amountStr: string })[]>(
    Array(RIGHT_ROW_COUNT).fill(null).map(() => ({ particulars: '', qty: '', rate: '', amount: 0, amountStr: '' }))
  );

  const [header, setHeader] = useState<HeaderData>({
    gstin: '33GEXPM8650D1ZZ',
    mobile: '99409 91005',
    shopName: 'THIRUCHENDUR MURUGAN TRADERS',
    addressLine1: '4/254A1, Sarkar Kollapatti Post, Steel Plant Road',
    addressLine2: 'Majaragollappatti, Salem - 636 030.',
  });

  const [email] = useState('thiruchendurmurugan9930@gmail.com');
  const [customer, setCustomer] = useState<CustomerData>({
    no: '',
    to: '',
    date: new Date().toLocaleDateString('en-IN'),
    gstNo: '',
  });

  const [tax, setTax] = useState<TaxData>({
    discountPercent: 0,
    sgstPercent: 0,
    cgstPercent: 0,
    igstPercent: 0,
  });

  const [showLedgerPanel, setShowLedgerPanel] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingMsg, setProcessingMsg] = useState('');

  const handleItemChange = (side: 'left' | 'right', index: number, field: keyof QuotationItem | 'amountStr', value: string) => {
    const updateFn = side === 'left' ? setLeftItems : setRightItems;
    updateFn(prev => {
      const newItems = [...prev];
      const item = { ...newItems[index] };
      
      if (field === 'particulars') item.particulars = value;
      if (field === 'qty') item.qty = value;
      if (field === 'rate') item.rate = value;
      if (field === 'amountStr') item.amountStr = value;

      if (field === 'qty' || field === 'rate') {
        const q = parseFloat(item.qty) || 0;
        const r = parseFloat(item.rate) || 0;
        if (q > 0 && r > 0) {
          item.amount = q * r;
          item.amountStr = item.amount.toFixed(2);
        }
      }

      if (field === 'amountStr') {
        item.amount = parseFloat(value) || 0;
      }

      newItems[index] = item;
      return newItems;
    });
  };

  const addItemFromLibrary = (productName: string) => {
    let found = false;
    const newLeft = [...leftItems];
    for (let i = 0; i < LEFT_ROW_COUNT; i++) {
      if (!newLeft[i].particulars.trim()) {
        newLeft[i].particulars = productName;
        setLeftItems(newLeft);
        found = true;
        break;
      }
    }
    
    if (!found) {
      const newRight = [...rightItems];
      for (let i = 0; i < RIGHT_ROW_COUNT - 4; i++) {
        if (!newRight[i].particulars.trim()) {
          newRight[i].particulars = productName;
          setRightItems(newRight);
          found = true;
          break;
        }
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, side: 'left' | 'right', index: number, field: string) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      let nextFieldId = '';
      if (field === 'particulars') nextFieldId = `${side}-qty-${index}`;
      else if (field === 'qty') nextFieldId = `${side}-rate-${index}`;
      else if (field === 'rate') nextFieldId = `${side}-amountStr-${index}`;
      else if (field === 'amountStr') {
        const rowLimit = side === 'left' ? LEFT_ROW_COUNT : RIGHT_ROW_COUNT;
        if (index < rowLimit - 1) {
          nextFieldId = `${side}-particulars-${index + 1}`;
        } else if (side === 'left') {
          nextFieldId = `right-particulars-0`;
        }
      }

      if (nextFieldId) {
        const nextEl = document.getElementById(nextFieldId);
        if (nextEl) (nextEl as HTMLElement).focus();
      }
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setProcessingMsg('Scanning Quotation...');
    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const base64Data = e.target?.result?.toString().split(',')[1];
        if (!base64Data) return;

        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: [
            { inlineData: { mimeType: file.type, data: base64Data } },
            { text: "Extract particulars, qty, rate, and amount. JSON format." }
          ],
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  particulars: { type: Type.STRING },
                  qty: { type: Type.STRING },
                  rate: { type: Type.STRING },
                  amount: { type: Type.STRING }
                }
              }
            }
          }
        });

        const extracted = JSON.parse(response.text || '[]');
        const newLeft = Array(LEFT_ROW_COUNT).fill(null).map(() => ({ particulars: '', qty: '', rate: '', amount: 0, amountStr: '' }));
        const newRight = Array(RIGHT_ROW_COUNT).fill(null).map(() => ({ particulars: '', qty: '', rate: '', amount: 0, amountStr: '' }));

        extracted.forEach((item: any, idx: number) => {
          const val = parseFloat(item.amount) || 0;
          const formatted = { particulars: item.particulars, qty: item.qty, rate: item.rate, amount: val, amountStr: val > 0 ? val.toFixed(2) : '' };
          if (idx < LEFT_ROW_COUNT) newLeft[idx] = formatted;
          else if (idx < LEFT_ROW_COUNT + RIGHT_ROW_COUNT) newRight[idx - LEFT_ROW_COUNT] = formatted;
        });

        setLeftItems(newLeft);
        setRightItems(newRight);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error(err);
      alert("AI Scan failed.");
    } finally {
      setIsProcessing(false);
      setProcessingMsg('');
    }
  };

  const calculateSubtotal = () => {
    return leftItems.reduce((acc, i) => acc + i.amount, 0) + 
           rightItems.slice(0, 26).reduce((acc, i) => acc + i.amount, 0);
  };

  const subtotal = calculateSubtotal();
  const sgst = (subtotal * tax.sgstPercent) / 100;
  const cgst = (subtotal * tax.cgstPercent) / 100;
  const igst = (subtotal * tax.igstPercent) / 100;
  const grandTotal = subtotal + sgst + cgst + igst;

  const downloadPDF = async () => {
    if (!billRef.current) return;
    setIsProcessing(true);
    setProcessingMsg('Creating PDF...');
    
    try {
      const canvas = await html2canvas(billRef.current, { 
        scale: 4, 
        useCORS: true,
        backgroundColor: "#ffffff",
        onclone: (clonedDoc: Document) => {
          const inputs = clonedDoc.querySelectorAll('input, textarea');
          inputs.forEach((el: any) => {
            const div = clonedDoc.createElement('div');
            div.innerText = el.value || '';
            const s = window.getComputedStyle(el);
            div.style.fontFamily = s.fontFamily;
            div.style.fontSize = s.fontSize;
            div.style.fontWeight = '700';
            div.style.color = '#000000';
            div.style.whiteSpace = 'pre-wrap';
            div.style.wordBreak = 'break-word';
            div.style.textAlign = s.textAlign;
            div.style.padding = s.padding;
            el.parentNode.replaceChild(div, el);
          });
        }
      });

      const imgData = canvas.toDataURL('image/jpeg', 1.0);
      const pdf = new jspdf.jsPDF('p', 'mm', 'a4');
      pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
      pdf.save(`Quotation_${customer.no || 'EST'}.pdf`);
    } catch (err) {
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const autoResize = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    e.target.style.height = 'auto';
    e.target.style.height = e.target.scrollHeight + 'px';
  };

  const allActiveItems = [
    ...leftItems.map((item, idx) => ({ ...item, sno: idx + 1 })),
    ...rightItems.map((item, idx) => ({ ...item, sno: idx + 31 }))
  ].filter(i => i.particulars.trim() !== '' && i.sno <= 56);

  return (
    <div className="min-h-screen bg-gray-100 py-6 px-4 relative pb-20">
      {isProcessing && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[9999] flex flex-col items-center justify-center text-white">
          <div className="w-12 h-12 border-4 border-white/30 border-t-white rounded-full animate-spin mb-4"></div>
          <p className="text-lg font-bold uppercase tracking-widest">{processingMsg}</p>
        </div>
      )}

      <div className="max-w-4xl mx-auto mb-6 p-6 bg-white rounded-xl shadow-lg no-print border border-slate-200">
        <div className="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
          <h2 className="text-xl font-black text-slate-800 uppercase tracking-tight">Shop Estimation Tool</h2>
          <div className="flex flex-wrap gap-2">
            <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*" className="hidden" />
            <button onClick={() => fileInputRef.current?.click()} className="bg-indigo-600 text-white px-5 py-2.5 rounded-lg font-bold hover:bg-indigo-700 transition text-xs uppercase shadow-md">AI Extract</button>
            <button onClick={() => setShowLedgerPanel(!showLedgerPanel)} className="bg-emerald-600 text-white px-5 py-2.5 rounded-lg font-bold hover:bg-emerald-700 transition text-xs uppercase shadow-md flex items-center gap-2">
              <span className="w-2 h-2 bg-white rounded-full animate-pulse"></span>
              Product Ledger
            </button>
            <button onClick={downloadPDF} className="bg-blue-600 text-white px-5 py-2.5 rounded-lg font-bold hover:bg-blue-700 transition text-xs uppercase shadow-md">Save A4 PDF</button>
            <button onClick={() => window.print()} className="bg-slate-900 text-white px-5 py-2.5 rounded-lg font-bold hover:bg-slate-800 transition text-xs uppercase shadow-md">Print</button>
          </div>
        </div>

        {showLedgerPanel && (
          <div className="mb-8 ledger-summary-panel border-2 border-slate-100 grid md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <h3 className="text-sm font-black text-emerald-800 border-b pb-2 uppercase tracking-widest">Calculated Ledger</h3>
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-emerald-50 text-emerald-900 font-black">
                    <th className="text-left p-1.5 border uppercase">S.NO</th>
                    <th className="text-left p-1.5 border uppercase">PRODUCT DETAILS</th>
                    <th className="text-right p-1.5 border uppercase">AMOUNT</th>
                  </tr>
                </thead>
                <tbody>
                  {allActiveItems.length === 0 ? (
                    <tr><td colSpan={3} className="p-4 text-center text-gray-400 italic">No products added.</td></tr>
                  ) : (
                    allActiveItems.map((item, idx) => (
                      <tr key={idx} className="border-b">
                        <td className="p-1.5 font-bold">{item.sno}</td>
                        <td className="p-1.5">{item.particulars} <span className="text-gray-400">({item.qty})</span></td>
                        <td className="p-1.5 text-right font-black">₹{item.amount.toFixed(2)}</td>
                      </tr>
                    ))
                  )}
                  {allActiveItems.length > 0 && (
                    <tr className="bg-emerald-50 font-black">
                      <td colSpan={2} className="p-1.5 text-right uppercase">Total:</td>
                      <td className="p-1.5 text-right">₹{subtotal.toFixed(2)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="space-y-4">
              <h3 className="text-sm font-black text-indigo-800 border-b pb-2 uppercase tracking-widest">Product Library (Quick Add)</h3>
              <div className="space-y-5">
                {Object.entries(PRODUCT_LIBRARY).map(([category, items]) => (
                  <div key={category}>
                    <p className="text-[10px] font-black uppercase text-indigo-400 mb-2">{category}</p>
                    <div className="flex flex-wrap gap-2">
                      {items.map(item => (
                        <span key={item} onClick={() => addItemFromLibrary(item)} className="product-tag">
                          + {item}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-4">
          {["sgstPercent", "cgstPercent", "igstPercent"].map((f) => (
            <div key={f} className="space-y-1">
              <label className="text-[10px] font-black uppercase text-slate-400">{f.replace("Percent","").toUpperCase()} %</label>
              <input type="number" className="w-full border-2 border-slate-100 p-2 rounded-lg text-xs font-bold focus:border-indigo-300 outline-none transition" value={(tax as any)[f]} onChange={e => setTax({...tax, [f]: Number(e.target.value)})} />
            </div>
          ))}
        </div>
      </div>

      <div ref={billRef} className="print-container bg-white mx-auto shadow-2xl">
        <div className="flex justify-between items-center text-[10px] font-bold pb-1 mb-1">
          <div>GSTIN: {header.gstin}</div>
          <div className="text-sm font-black tracking-[0.2em] uppercase text-sky-500">ESTIMATION</div>
          <div>Cell: {header.mobile}</div>
        </div>

        <div className="text-center mb-1">
          <h1 className="text-[28px] font-black text-sky-500 uppercase leading-tight tracking-tight">{header.shopName}</h1>
          <div className="calibri text-[11px] font-bold uppercase leading-snug text-slate-700">
            <p>{header.addressLine1}</p>
            <p>{header.addressLine2}</p>
            <p className="lowercase normal-case italic font-medium text-slate-500">{email}</p>
          </div>
        </div>

        <div className="text-[11px] font-bold uppercase space-y-1.5 mb-2 mt-1">
          <div className="flex justify-between">
            <div className="flex items-center">No.<input className="ml-1 w-24 outline-none border-b border-dotted border-black px-1 font-black bg-transparent" value={customer.no} onChange={e => setCustomer({...customer, no: e.target.value})} /></div>
            <div className="flex items-center">DATE : <input className="ml-1 w-44 outline-none border-b border-dotted border-black px-1 font-black bg-transparent" value={customer.date} onChange={e => setCustomer({...customer, date: e.target.value})} placeholder=" : ...................." /></div>
          </div>
          <div className="flex justify-between">
            <div className="flex-grow flex items-center pr-4">TO:.. <input className="ml-1 flex-grow outline-none border-b border-dotted border-black px-1 font-black bg-transparent" value={customer.to} onChange={e => setCustomer({...customer, to: e.target.value})} placeholder="........................................................" /></div>
            <div className="flex items-center">GST NO: <input className="ml-1 w-44 outline-none border-b border-dotted border-black px-1 font-black bg-transparent" value={customer.gstNo} onChange={e => setCustomer({...customer, gstNo: e.target.value})} placeholder="...................." /></div>
          </div>
        </div>

        <div className="ledger-table-container">
          <div className="ledger-side border-r border-black">
            <div className="ledger-row ledger-header">
              <div className="col-sno border-r border-black">S.NO</div>
              <div className="col-particulars border-r border-black">PARTICULARS</div>
              <div className="col-qty border-r border-black">QTY</div>
              <div className="col-rate border-r border-black">RATE</div>
              <div className="col-value">AMOUNT</div>
            </div>
            {leftItems.map((item, idx) => (
              <div key={idx} className="ledger-row">
                <div className="col-sno">{idx + 1}</div>
                <div className="col-particulars">
                  <textarea id={`left-particulars-${idx}`} rows={1} value={item.particulars} onChange={e => { handleItemChange('left', idx, 'particulars', e.target.value); autoResize(e); }} onKeyDown={e => handleKeyDown(e, 'left', idx, 'particulars')} className="ledger-textarea" placeholder="..." />
                </div>
                <div className="col-qty">
                  <input id={`left-qty-${idx}`} value={item.qty} onChange={e => handleItemChange('left', idx, 'qty', e.target.value)} onKeyDown={e => handleKeyDown(e, 'left', idx, 'qty')} className="ledger-input" />
                </div>
                <div className="col-rate">
                  <input id={`left-rate-${idx}`} value={item.rate} onChange={e => handleItemChange('left', idx, 'rate', e.target.value)} onKeyDown={e => handleKeyDown(e, 'left', idx, 'rate')} className="ledger-input" />
                </div>
                <div className="col-value">
                  <input id={`left-amountStr-${idx}`} value={item.amountStr} onChange={e => handleItemChange('left', idx, 'amountStr', e.target.value)} onKeyDown={e => handleKeyDown(e, 'left', idx, 'amountStr')} className="ledger-input text-right" />
                </div>
              </div>
            ))}
          </div>

          <div className="ledger-side">
            <div className="ledger-row ledger-header">
              <div className="col-sno border-r border-black">S.NO</div>
              <div className="col-particulars border-r border-black">PARTICULARS</div>
              <div className="col-qty border-r border-black">QTY</div>
              <div className="col-rate border-r border-black">RATE</div>
              <div className="col-value">AMOUNT</div>
            </div>
            {rightItems.map((item, idx) => {
              const sno = idx + 31;
              const isTaxRow = sno >= 57;
              let label = '';
              let val = '';
              if (sno === 57) { label = 'SGST'; val = sgst > 0 ? sgst.toFixed(2) : ''; }
              else if (sno === 58) { label = 'CGST'; val = cgst > 0 ? cgst.toFixed(2) : ''; }
              else if (sno === 59) { label = 'IGST'; val = igst > 0 ? igst.toFixed(2) : ''; }
              else if (sno === 60) { label = 'GRAND TOTAL'; val = grandTotal.toFixed(2); }

              return (
                <div key={idx} className="ledger-row">
                  <div className="col-sno">{sno}</div>
                  <div className="col-particulars">
                    {isTaxRow ? (
                      <div className="tax-label">{label}</div>
                    ) : (
                      <textarea id={`right-particulars-${idx}`} rows={1} value={item.particulars} onChange={e => { handleItemChange('right', idx, 'particulars', e.target.value); autoResize(e); }} onKeyDown={e => handleKeyDown(e, 'right', idx, 'particulars')} className="ledger-textarea" placeholder="..." />
                    )}
                  </div>
                  <div className="col-qty">
                    {!isTaxRow && <input id={`right-qty-${idx}`} value={item.qty} onChange={e => handleItemChange('right', idx, 'qty', e.target.value)} onKeyDown={e => handleKeyDown(e, 'right', idx, 'qty')} className="ledger-input" />}
                  </div>
                  <div className="col-rate">
                    {!isTaxRow && <input id={`right-rate-${idx}`} value={item.rate} onChange={e => handleItemChange('right', idx, 'rate', e.target.value)} onKeyDown={e => handleKeyDown(e, 'right', idx, 'rate')} className="ledger-input" />}
                  </div>
                  <div className="col-value">
                    {isTaxRow ? (
                       <div className="text-right font-black w-full pr-1 text-[12px]">{val}</div>
                    ) : (
                      <input id={`right-amountStr-${idx}`} value={item.amountStr} onChange={e => handleItemChange('right', idx, 'amountStr', e.target.value)} onKeyDown={e => handleKeyDown(e, 'right', idx, 'amountStr')} className="ledger-input text-right" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-col items-end pr-2">
          <p className="text-[11px] font-black text-sky-500 italic">For {header.shopName}</p>
          <div className="h-10"></div>
          <p className="text-[10.5px] font-black uppercase tracking-wider border-t-2 border-transparent">Authorised Signatory</p>
        </div>
      </div>
    </div>
  );
};

export default App;
