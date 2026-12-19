import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom';
import Loading from './Loading';
import "./DataSearch.css"
import Whatsapp from "../assets/whatsapp.png"
import Delete from "../assets/delete.png"
import PrintIcon from "../assets/print.png"

import * as XLSX from 'xlsx';
import AscendingIcon from '../assets/ascending.png'
import SelectAllWithModal from './SelectAllWithModal';
import { readCompanyFile, replaceCompanyData, writeCompanyFile } from '../utils/jsonFile';

const phoneKeyWords = ['phone', 'mobile', 'contact', 'whatsapp', 'whats_app', 'number'];
const DEFAULT_PRINT_FIELDS = [
  { key: 'company_name', label: 'Company Name' },
  { key: 'product_name', label: 'Product Name' },
  { key: 'box_size', label: 'Size' },
  { key: 'remarks', label: 'Remarks' },
  { key: 'quantity', label: 'Quantity' },
  { key: 'board', label: 'Board1' },
  { key: 'board1', label: 'Board2' },
  { key: 'board2', label: 'Board3' },
  { key: 'colors', label: 'Color' },
];
const DEFAULT_PRINT_FONT_SIZE = 14;
const DEFAULT_PRINT_CELL_PADDING = 4;
const DEFAULT_PRINT_HORIZONTAL_PADDING = 4;
const DEFAULT_PRINT_ALIGNMENT = 'left';
const PRINT_SETTINGS_STORAGE_KEY = 'rateCalculatorPrintSettings';
const parsePrintSetting = (value, fallback, min, max) => {
  const text = String(value).trim();
  if (!text) return { value: fallback, valid: true };
  if (!/^\d+$/.test(text)) return { value: fallback, valid: false };

  const parsed = Number.parseInt(text, 10);
  return parsed >= min && parsed <= max
    ? { value: parsed, valid: true }
    : { value: fallback, valid: false };
};
const loadSavedPrintSettings = () => {
  try {
    const saved = JSON.parse(window.localStorage.getItem(PRINT_SETTINGS_STORAGE_KEY) || '{}');
    return {
      fontSize: parsePrintSetting(saved.fontSize, DEFAULT_PRINT_FONT_SIZE, 0, 100).value,
      cellPadding: parsePrintSetting(saved.cellPadding, DEFAULT_PRINT_CELL_PADDING, 0, 10000).value,
      horizontalPadding: parsePrintSetting(saved.horizontalPadding, DEFAULT_PRINT_HORIZONTAL_PADDING, 0, 10000).value,
      alignment: ['left', 'center', 'right'].includes(saved.alignment) ? saved.alignment : DEFAULT_PRINT_ALIGNMENT,
    };
  } catch (error) {
    return { fontSize: DEFAULT_PRINT_FONT_SIZE, cellPadding: DEFAULT_PRINT_CELL_PADDING, horizontalPadding: DEFAULT_PRINT_HORIZONTAL_PADDING, alignment: DEFAULT_PRINT_ALIGNMENT };
  }
};
const normalizePhone = (value) => String(value || '').replace(/\D/g, '');

const getPhoneFromRow = (row) => {
  if (!row) return '';

  const phoneKey = Object.keys(row).find((key) => (
    phoneKeyWords.some((word) => key.toLowerCase().includes(word))
  ));

  return phoneKey ? normalizePhone(row[phoneKey]) : '';
};

const getWhatsappNumber = (value) => {
  const digits = normalizePhone(value);

  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;

  return '';
};

const getXmlText = (doc, names) => {
  for (const name of names) {
    const node = Array.from(doc.getElementsByTagName('*')).find((item) => (
      item.nodeName.toLowerCase().endsWith(name.toLowerCase())
    ));

    if (node?.textContent?.trim()) return node.textContent.trim();
  }

  return '';
};

const parseWindowsContact = (content, fallbackName) => {
  const doc = new DOMParser().parseFromString(content, 'text/xml');
  const name = getXmlText(doc, ['FormattedName', 'FileAs', 'FullName']) || fallbackName;
  const phones = Array.from(doc.getElementsByTagName('*'))
    .filter((node) => node.nodeName.toLowerCase().includes('phone'))
    .map((node) => normalizePhone(node.textContent))
    .filter((phone) => phone.length >= 10);

  return phones.map((phone) => ({ phone, name, source: 'OS Contacts' }));
};

const parseVCard = (content, fallbackName) => {
  const name = content.match(/^FN(?:;[^:]*)?:(.+)$/im)?.[1]?.trim() || fallbackName;
  const phones = Array.from(content.matchAll(/^TEL(?:;[^:]*)?:(.+)$/gim))
    .map((match) => normalizePhone(match[1]))
    .filter((phone) => phone.length >= 10);

  return phones.map((phone) => ({ phone, name, source: 'OS Contacts' }));
};

const readOsContacts = async () => {
  if (!window.require) return [];

  const fs = window.require('fs');
  const path = window.require('path');
  const os = window.require('os');
  const contactsDir = path.join(os.homedir(), 'Contacts');

  const readContactFiles = async (dir) => {
    let entries = [];

    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch (err) {
      return [];
    }

    const contacts = await Promise.all(entries.map(async (entry) => {
      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        return readContactFiles(fullPath);
      }

      const extension = path.extname(entry.name).toLowerCase();
      if (!['.contact', '.vcf', '.vcard'].includes(extension)) return [];

      try {
        const content = await fs.promises.readFile(fullPath, 'utf8');
        const fallbackName = path.basename(entry.name, extension);
        return extension === '.contact'
          ? parseWindowsContact(content, fallbackName)
          : parseVCard(content, fallbackName);
      } catch (err) {
        return [];
      }
    }));

    return contacts.flat();
  };

  return readContactFiles(contactsDir);
};

const DataSearch = ({ contract }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [dataValues, setDataValues] = useState();
  const [searchData, setSearchData] = useState();
  const [mssgModal, setMssgModal] = useState(false)
  const [deleteModal, setDeleteModal] = useState(false)
  const [deleteIndex, setDeleteIndex] = useState(false)
  const [phoneNumber, setPhoneNUmber] = useState("")
  const [phoneSuggestions, setPhoneSuggestions] = useState([])
  const [showPhoneSuggestions, setShowPhoneSuggestions] = useState(false)
  const [contactsLoaded, setContactsLoaded] = useState(false)
  const [selectedIds, setSelectedIds] = useState([]);


  const [wid, setWid] = useState("")
  const [wText, setWText] = useState("")
  const [printData, setPrintData] = useState("")
  const [printPreview, setPrintPreview] = useState("")
  const [extraPrintFields, setExtraPrintFields] = useState([])
  const [showPrintFieldPicker, setShowPrintFieldPicker] = useState(false)
  const [selectedPrintFields, setSelectedPrintFields] = useState([])
  const [printCellSize, setPrintCellSize] = useState(() => String(loadSavedPrintSettings().fontSize))
  const [printCellPadding, setPrintCellPadding] = useState(() => String(loadSavedPrintSettings().cellPadding))
  const [printHorizontalPadding, setPrintHorizontalPadding] = useState(() => String(loadSavedPrintSettings().horizontalPadding))
  const [printAlignment, setPrintAlignment] = useState(() => loadSavedPrintSettings().alignment)

  const [printModal, setPrintModal] = useState(false)


  useEffect(() => {
    const loadData = async () => {
      const data_values = await readCompanyFile(process.env.REACT_APP_INPUTFILE);
      setDataValues(data_values.companyData);
      setPhoneSuggestions(buildPhoneSuggestions(data_values.companyData));

      const temp = data_values.companyData.map((key, index) => [key, index]);
      setSearchData(temp.reverse());
    };

    loadData().catch((err) => console.error("Error reading input file:", err));
  }, []);

  const openWhatsappModal = () => {
    setMssgModal(true);
    if (contactsLoaded || !dataValues) return;
    setContactsLoaded(true);
    readOsContacts()
      .then((contacts) => setPhoneSuggestions(buildPhoneSuggestions(dataValues, contacts)))
      .catch((err) => console.error('Error reading OS contacts:', err));
  };

  const buildPhoneSuggestions = (rows, osContacts = []) => {
    const phonesByNumber = new Map();

    (rows || []).forEach((row) => {
      const phone = getPhoneFromRow(row);
      if (!phone) return;

      const displayPhone = phone.length === 12 && phone.startsWith('91') ? phone.slice(2) : phone;
      phonesByNumber.set(displayPhone, {
        phone: displayPhone,
        name: row.company_name || '',
        company: row.company_name || '',
        product: row.product_name || '',
        source: 'Saved Data',
      });
    });

    osContacts.forEach((contact) => {
      const phone = contact.phone.length === 12 && contact.phone.startsWith('91')
        ? contact.phone.slice(2)
        : contact.phone;

      if (!phone || phonesByNumber.has(phone)) return;

      phonesByNumber.set(phone, {
        phone,
        name: contact.name || '',
        company: contact.name || '',
        product: '',
        source: contact.source || 'OS Contacts',
      });
    });

    return Array.from(phonesByNumber.values());
  };

  const navigate = useNavigate();
  const SearchData = async (e) => {
    if (e.target.value === "") setSearchData(dataValues)
    var searchKey = e.target.value
    var temp = []
    dataValues.forEach((key, index) => {
      for (const subKey in key) {
        if (String(key[subKey]).toLowerCase().includes(searchKey.toLowerCase())) {
          temp.push([key, index])
          break

        }
      }
    });
    setSearchData(temp.reverse())
  }
  function ExportToExcel() {
    const worksheet = XLSX.utils.json_to_sheet(dataValues);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');
    XLSX.writeFile(workbook, 'data.xlsx');
  }

  function ExportSelectedToExcel() {
    if (!selectedIds.length) return alert("No rows selected!");
    console.log(selectedIds)
    const selectedKeys = ["company_name", "product_name", "grand_total", "rate_per_piece", "box_size", "quantity"]; // add/remove keys here
    const selectedData = selectedIds.map((id) => {
      const row = dataValues[id]; // dataValues is an object now
      if (!row) return {}; // safety check

      return Object.fromEntries(
        Object.entries(row).filter(([key]) => selectedKeys.includes(key))
      );
    });


    const worksheet = XLSX.utils.json_to_sheet(selectedData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Selected Data');
    XLSX.writeFile(workbook, 'selected_data.xlsx');
  }

  const getPrintRecord = (value) => {
    const srNumber = parseInt(value, 10);
    if (!Number.isInteger(srNumber) || srNumber < 1) return null;
    return dataValues?.find((record) => Number(record.srno) + 1 === srNumber) || dataValues?.[srNumber - 1] || null;
  };

  const getPrintKeys = (record) => Object.keys(record || {}).filter((key) => key.toLowerCase() !== 'numbering');

  const changeWText = (e, fields = extraPrintFields, includedKeys = selectedPrintFields) => {
    try {
      const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
      const record = getPrintRecord(e.target.value);
      if (!record) throw new Error('Record not found');
      const availableKeys = getPrintKeys(record);
      const defaultKeys = DEFAULT_PRINT_FIELDS.map(({ key }) => key).filter((key) => availableKeys.includes(key));
      const activeKeys = includedKeys || defaultKeys;
      const printRows = [
        ...DEFAULT_PRINT_FIELDS.filter(({ key }) => availableKeys.includes(key) && activeKeys.includes(key))
          .map(({ key, label }) => ({ key: label, value: record[key] })),
        ...availableKeys.filter((key) => !defaultKeys.includes(key) && activeKeys.includes(key))
          .map((key) => ({ key, value: record[key] })),
      ];
      const customRows = fields.filter((field) => field.key.trim() || field.value.trim());
      const htmlRows = printRows.map(({ key, value }) => `<tr><th>${escapeHtml(key)}</th><td>${escapeHtml(value)}</td></tr>`).join('');
      const extraHtmlRows = customRows.map((field) => `<tr><th>${escapeHtml(field.key)}</th><td>${escapeHtml(field.value)}</td></tr>`).join('');
      setPrintData(`<table class='center'>${htmlRows}${extraHtmlRows}</table>`);
      setPrintPreview([
        ...printRows.map(({ key, value }) => `${key} : ${value ?? ''}`),
        ...customRows.map((field) => `${field.key} : ${field.value}`),
      ].join('\n'));
      setWText(`Company Name : ${record.company_name || ''}\nProduct Name : ${record.product_name || ''}\nSize : ${record.box_size || ''}\nOther Information : ${record.remarks || ''}\nQuantity : ${record.quantity || ''}\nGrand Total : ${record.grand_total || ''}\nRate Per Piece : ${record.rate_per_piece || ''}`);
    } catch (e) {
      setWText('Please re-enter the proper number');
      setPrintData('');
      setPrintPreview('');
    }
  };

  const togglePrintField = (key) => {
    const current = selectedPrintFields;
    const next = current.includes(key) ? current.filter((field) => field !== key) : [...current, key];
    setSelectedPrintFields(next);
    if (wid) changeWText({ target: { value: wid } }, extraPrintFields, next);
  };
  const handlePhoneChange = (value) => {
    setPhoneNUmber(value);
    setShowPhoneSuggestions(Boolean(value));
  };

  const matchingPhoneSuggestions = phoneSuggestions.filter((item) => {
    const searchKey = String(phoneNumber).toLowerCase();
    return (
      item.phone.includes(normalizePhone(searchKey))
      || item.name.toLowerCase().includes(searchKey)
      || item.company.toLowerCase().includes(searchKey)
      || item.product.toLowerCase().includes(searchKey)
    );
  }).slice(0, 8);

  const whatsappHref = getWhatsappNumber(phoneNumber)
    ? `https://wa.me/${getWhatsappNumber(phoneNumber)}?text=${encodeURIComponent(wText)}`
    : '';


  const readUploadFile = (e) => {
    e.preventDefault();
    if (e.target.files) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const data = e.target.result;
        const workbook = XLSX.read(data, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const json = XLSX.utils.sheet_to_json(worksheet);
        replaceCompanyData(process.env.REACT_APP_INPUTFILE, json).then(() => {
          setIsLoading(true)
          setTimeout(() => {
            setIsLoading(false);
            window.location.reload()
          }, 1500);
          // navigate("/data_search")
        }).catch((err) => console.error("Error importing input file:", err))
      };
      reader.readAsArrayBuffer(e.target.files[0]);
    }
  }

  const deleteProduct = async () => {
    try {
        const data_values = await readCompanyFile(process.env.REACT_APP_INPUTFILE);
        let temp = [];
        let dindex = 0;

        if (deleteIndex === "bulk") {
          data_values.companyData.forEach((item, i) => {
            if (!selectedIds.includes(i)) {
              item.srno = dindex++;
              temp.push(item);
            }
          });
        } else {
          data_values.companyData.forEach((item) => {
            if (parseInt(item.srno) !== parseInt(deleteIndex)) {
              item.srno = dindex++;
              temp.push(item);
            }
          });
        }

        data_values.companyData = temp;

        await writeCompanyFile(process.env.REACT_APP_INPUTFILE, data_values);
        setIsLoading(true);
        setTimeout(() => {
          setIsLoading(false);
          setSelectedIds([]);
          window.location.reload();
        }, 1500);
      } catch (parseErr) {
        console.error("Error parsing file:", parseErr);
      }
  };


  const printFontSetting = parsePrintSetting(printCellSize, DEFAULT_PRINT_FONT_SIZE, 0, 100);
  const printPaddingSetting = parsePrintSetting(printCellPadding, DEFAULT_PRINT_CELL_PADDING, 0, 10000);
  const printHorizontalPaddingSetting = parsePrintSetting(printHorizontalPadding, DEFAULT_PRINT_HORIZONTAL_PADDING, 0, 10000);
  const printSettingsValid = printFontSetting.valid && printPaddingSetting.valid && printHorizontalPaddingSetting.valid;

  const handlePrint = () => {
    if (!printSettingsValid) return;
    setPrintCellSize(String(printFontSetting.value));
    setPrintCellPadding(String(printPaddingSetting.value));
    setPrintHorizontalPadding(String(printHorizontalPaddingSetting.value));
    try {
      window.localStorage.setItem(PRINT_SETTINGS_STORAGE_KEY, JSON.stringify({
        fontSize: printFontSetting.value,
        cellPadding: printPaddingSetting.value,
        horizontalPadding: printHorizontalPaddingSetting.value,
        alignment: printAlignment,
      }));
    } catch (error) {
      // Printing still works if browser storage is unavailable.
    }
    const currentDate = new Date().toLocaleDateString();
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write('<html><head><title>Print</title>');
    printWindow.document.write(
      '<style>' +
      '@page { margin: 5mm; }' +
      'body { margin: 0; font-family: Roboto, Arial, sans-serif; color: #000; font-size: ' + printFontSetting.value + 'px; }' +
      '.print-content { width: max-content; max-width: 100%; margin: 0 auto; box-sizing: border-box; }' +
      'table { width: 100%; max-width: 100%; border-collapse: collapse; margin: 0; border: 1px solid black; table-layout: auto; }' +
      'th, td { padding: ' + printPaddingSetting.value + 'px ' + printHorizontalPaddingSetting.value + 'px; font-size: ' + printFontSetting.value + 'px; line-height: 1.15; text-align: ' + printAlignment + '; vertical-align: top; border: 1px solid black; overflow-wrap: anywhere; }' +
      '.header-row { display: flex; flex-direction: row; justify-content: space-between; align-items: center; gap: 12px; margin: 0 0 2px; width: 100%; max-width: 100%; box-sizing: border-box; text-align: center; }' +
      '.company-name { flex: 1 1 auto; min-width: 0; font-size: ' + printFontSetting.value + 'px; font-weight: bold; margin: 0; line-height: 1.1; text-align: left; overflow-wrap: anywhere; }' +
      '.date { flex: 0 0 auto; font-size: ' + printFontSetting.value + 'px; margin: 0; line-height: 1.1; text-align: right; white-space: nowrap; }' +
      '</style>'
    );
    printWindow.document.write('</head><body>');
    printWindow.document.write('<div class="print-content"><div class="header-row">');
    printWindow.document.write('<div class="company-name">Shree Vallabh Packaging</div>');
    printWindow.document.write('<div class="date">' + currentDate + '</div>');
    printWindow.document.write('</div>');
    printWindow.document.write(printData);
    printWindow.document.write('</div>');
    printWindow.document.write('</body></html>');
    printWindow.document.close();
    printWindow.print();
  };

  const toggleRowSelection = (id) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };


  if (!searchData) return <Loading value="Loading data..." />;

  return (
    <div className='pt-8 pb-20 w-screen flex h-screen'>
      {!isLoading ? (
        <div className='w-screen  tracking-wide rounded-3xl mt-20 '>
          <div className='flex'>
            <label for="default-search" className="mb-2 text-sm font-medium text-gray-900 sr-only dark:text-white">Search</label>
            <div className="relative w-5/12 mb-4">
              <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                <svg aria-hidden="true" className="w-5 h-5 text-gray-500 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
              </div>
              <input onChange={(e) => { SearchData(e) }} type="search" id="default-search" className="block text-white text-xl bg-inherit w-full p-4 pl-10 text-sm text-gray-900 border border-gray-300 rounded-lg bg-gray-50 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white dark:focus:ring-blue-500 dark:focus:border-blue-500" placeholder="Search Mockups, Logos..." required />
              {/* <button type="submit" className="text-white text-xl absolute right-2.5 bottom-2.5 bg-zinc-500 hover:bg-zinc-600 focus:ring-4 focus:outline-none focus:ring-blue-300 font-medium rounded-lg text-sm px-4 py-2  ">Search</button> */}

            </div>
            <div className="pl-4 flex flex-row justify-around w-7/12">
              <button className="text-white text-xl h-fit bg-zinc-700 hover:bg-zinc-800 focus:ring-4 focus:outline-none focus:ring-blue-300 font-medium rounded-lg text-sm px-4 py-2 mt-2 mr-2">
                <label className="cursor-pointer" htmlFor="upload">ImportFromExcel</label>
                <input
                  className='hidden '
                  type="file"
                  name="upload"
                  id="upload"
                  onChange={readUploadFile}
                />
                {/* <span className="relative">ImportToExcel</span> */}
              </button>
              <button onClick={() => ExportToExcel()} className="text-white text-xl h-fit bg-zinc-700 hover:bg-zinc-800 focus:ring-4 focus:outline-none focus:ring-blue-300 font-medium rounded-lg text-sm px-4 py-2 mt-2 mr-2">

                <span className="relative">ExportToExcel</span>
              </button>
              <button onClick={() => ExportSelectedToExcel()} className="text-white text-xl h-fit bg-green-700 hover:bg-green-800 focus:ring-4 focus:outline-none focus:ring-blue-300 font-medium rounded-lg text-sm px-4 py-2 mt-2 mr-2">
                Export Selected
              </button>
              <button
                onClick={() => {
                  if (selectedIds.length === 0) {
                    alert("No rows selected!");
                  } else {
                    setDeleteModal(true);
                    setDeleteIndex("bulk"); // special value for bulk delete
                  }
                }}
                className="text-white text-xl h-fit bg-red-700 hover:bg-red-800 focus:ring-4 focus:outline-none focus:ring-blue-300 font-medium rounded-lg text-sm px-4 py-2 mt-2 mr-2"
              >
                <span className="relative"><img src={Delete} alt="" /></span>
              </button>


              {/* <a href="https://wa.me/919825328865?text=hello" target="_blank" rel="noopener noreferrer"> */}
              <button onClick={openWhatsappModal} className="text-white text-xl h-fit bg-zinc-700 hover:bg-zinc-800 focus:ring-4 focus:outline-none focus:ring-blue-300 font-medium rounded-lg text-sm px-4 py-2 mt-2 mr-2">

                <span className="relative"><img src={Whatsapp} alt="" /></span>
              </button>
              <button onClick={(e) => setPrintModal(true)} className="text-white text-xl h-fit bg-zinc-700 hover:bg-zinc-800 focus:ring-4 focus:outline-none focus:ring-blue-300 font-medium rounded-lg text-sm px-4 py-2 mt-2 mr-2">

                <span className="relative"><img src={PrintIcon} alt="" /></span>
              </button>
            </div>
          </div>
          {/* overflow-x-auto */}
          <div className="relative table_body w-screen  shadow-md sm:rounded-lg">
            <table className="w-screen text-sm text-left text-gray-500 dark:text-gray-400">
              <thead className="text-lg  text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-400">
                <tr>
                  <th scope="col" className="px-2 py-3">
                    <SelectAllWithModal
                      onApplySelection={(ids) => {
                        if (ids === 'ALL') {
                          // Select all visible rows
                          const allIds = searchData && searchData.map(row => row[1]); // assuming your table data has `id`
                          setSelectedIds(allIds);
                        } else {
                          setSelectedIds(ids);
                        }
                      }}
                      validIds={searchData.map(a=>a[1])}
                    />

                  </th>

                  <th scope="col" className="px-6 py-3">
                    <div className='flex'>
                      Sr no. <img src={AscendingIcon} className='pl-2 cursor-pointer' onClick={() => { setSearchData([...searchData].reverse()) }} alt="" />
                    </div>
                  </th>
                  <th scope="col" className="px-6 py-3">
                    Company Name
                  </th>
                  <th scope="col" className="px-6 py-3">
                    Product Name
                  </th>
                  <th scope="col" className="px-6 py-3">
                    Grand Total
                  </th>
                  <th scope="col" className="px-6 py-3">
                    Rate per piece
                  </th>
                  <th scope="col" className="px-6 py-3">
                    Box Size
                  </th>
                  <th scope="col" className="px-6 py-3">
                    Date
                  </th>

                </tr>
              </thead>
              <tbody className="bg-inherit table_body" >
                {!searchData ? "" :
                  searchData.map((data, index) => (
                    <tr
                      key={data[1]} // Ensure this is stable and unique
                      onClick={() => navigate("/rate_calculator", { state: data })}
                      className=" border-b border-opacity-5 bg-inherit  hover:bg-zinc-900 cursor-pointer"
                    >
                      <td className="text-lg text-white px-2 py-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(data[1])}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleRowSelection(data[1])}
                        />
                      </td>

                      <td className="text-lg text-white px-6 py-4">
                        {data[0].srno + 1}
                      </td>
                      <td className="text-lg text-white px-6 py-4">
                        {data[0].company_name}
                      </td>
                      <td className="text-lg text-white px-6 py-4">
                        {data[0].product_name}
                      </td>
                      <th scope="row" className="text-lg text-white px-6 py-4 font-medium text-gray-900 whitespace-nowrap dark:text-white">
                        {data[0].grand_total}
                      </th>
                      <td className="text-lg text-white px-6 py-4">
                        {data[0].rate_per_piece}
                      </td>
                      <td className="text-lg text-white px-6 py-4">
                        {data[0].box_size}
                      </td>
                      <td className="text-lg text-white px-6 py-4">
                        {data[0].date}
                      </td>

                    </tr>

                  )
                  )
                }
              </tbody>
            </table>

          </div>

          <div className={`absolute flex justify-center items-center z-50 ${mssgModal ? "block" : 'hidden'} p-4 overflow-x-hidden overflow-y-auto md:inset-0 h-[calc(100%-1rem)] md:h-full`}>
            <div className="relative w-full h-full max-w-md md:h-auto">
              <div className="relative bg-white rounded-lg shadow dark:bg-gray-700">
                <button type="button" onClick={(e) => { setMssgModal(false) }} className="absolute top-3 right-2.5 text-gray-400 bg-transparent hover:bg-gray-200 hover:text-gray-900 rounded-lg text-sm p-1.5 ml-auto inline-flex items-center dark:hover:bg-gray-800 dark:hover:text-white">
                  <svg aria-hidden="true" className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"></path></svg>
                  <span className="sr-only">Close modal</span>
                </button>
                <div className="p-6 ">
                  <div className='mb-4'>
                    <div>
                      <label for="w_num" className="block mb-2 text-sm font-medium text-gray-900 dark:text-white">Whatsapp Number</label>
                      <div className="relative">
                        <input
                          onChange={(e) => handlePhoneChange(e.target.value)}
                          onFocus={() => setShowPhoneSuggestions(Boolean(phoneNumber))}
                          value={phoneNumber}
                          type="text"
                          name="w_num"
                          id="w_num"
                          autoComplete="off"
                          placeholder="Type phone, company, or product"
                          className="bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 dark:bg-gray-600 dark:border-gray-500 dark:placeholder-gray-400 dark:text-white"
                          required
                        />
                        {showPhoneSuggestions && matchingPhoneSuggestions.length ? (
                          <div className="absolute z-50 mt-1 max-h-44 w-full overflow-y-auto rounded-lg bg-white shadow dark:bg-gray-800">
                            {matchingPhoneSuggestions.map((item) => (
                              <button
                                key={`${item.phone}-${item.company}-${item.product}`}
                                type="button"
                                onMouseDown={() => {
                                  setPhoneNUmber(item.phone);
                                  setShowPhoneSuggestions(false);
                                }}
                                className="block w-full px-3 py-2 text-left text-sm text-gray-800 hover:bg-gray-100 dark:text-gray-100 dark:hover:bg-gray-700"
                              >
                                <span className="font-semibold">{item.phone}</span>
                                <span className="ml-2 text-xs text-gray-500 dark:text-gray-300">
                                  {item.name || item.company}
                                </span>
                                <span className="ml-2 text-[11px] text-gray-400">{item.source}</span>
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <div id="dropdownHover" className="w-100 z-10 mt-4 mb-4 bg-white divide-y divide-gray-100 rounded-lg shadow w-100 dark:bg-gray-700">
                      <label for="w_num" className="block mb-2 text-sm font-medium text-gray-900 dark:text-white">Sr No</label>
                      <input onChange={(e) => { const record = getPrintRecord(e.target.value); const defaults = DEFAULT_PRINT_FIELDS.map(({ key }) => key).filter((key) => getPrintKeys(record).includes(key)); setWid(e.target.value); setSelectedPrintFields(defaults); changeWText(e, extraPrintFields, defaults); }} value={wid} type="text" name="w_num" id="w_num" className="bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 dark:bg-gray-600 dark:border-gray-500 dark:placeholder-gray-400 dark:text-white" required />
                    </div>
                    <div>
                      <label for="w-text" className="block mb-2 text-sm font-medium text-gray-900 dark:text-white">Please verify the text</label>
                      <textarea value={wText} className="bg-gray-50 h-44 border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 dark:bg-gray-600 dark:border-gray-500 dark:placeholder-gray-400 dark:text-white" >

                      </textarea>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!whatsappHref}
                    onClick={() => {
                      if (whatsappHref) window.open(whatsappHref, '_blank', 'noopener,noreferrer');
                    }}
                    className={`${whatsappHref ? 'bg-red-600 hover:bg-red-800' : 'bg-gray-500 cursor-not-allowed'} text-white focus:ring-4 focus:outline-none focus:ring-red-300 dark:focus:ring-red-800 font-medium rounded-lg text-sm inline-flex items-center px-5 py-2.5 text-center mr-2`}
                  >
                    <span className="relative">Whatsapp</span>
                  </button>
                  {!whatsappHref && phoneNumber ? (
                    <p className="mt-2 text-sm text-red-300">Enter a valid 10 digit mobile number.</p>
                  ) : null}


                </div>
              </div>
            </div>
          </div>

          <div className={`absolute flex justify-center items-center z-50 ${printModal ? "block" : 'hidden'} p-4 overflow-x-hidden overflow-y-auto md:inset-0 h-[calc(100%-1rem)] md:h-full`}>
            <div className="relative w-full max-w-xl max-h-full overflow-y-auto md:h-auto">
              <div className="relative bg-white rounded-lg shadow dark:bg-gray-700">
                <button type="button" onClick={(e) => { setPrintModal(false) }} className="absolute top-3 right-2.5 text-gray-400 bg-transparent hover:bg-gray-200 hover:text-gray-900 rounded-lg text-sm p-1.5 ml-auto inline-flex items-center dark:hover:bg-gray-800 dark:hover:text-white">
                  <svg aria-hidden="true" className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"></path></svg>
                  <span className="sr-only">Close modal</span>
                </button>
                <div className="p-6 ">
                  <div className='mb-4'>
                    <div id="dropdownHover" className="w-100 z-10 mt-4 mb-4 bg-white divide-y divide-gray-100 rounded-lg shadow w-100 dark:bg-gray-700">
                      <label for="w_num" className="block mb-2 text-sm font-medium text-gray-900 dark:text-white">Sr No</label>
                      <input onChange={(e) => { const record = getPrintRecord(e.target.value); const defaults = DEFAULT_PRINT_FIELDS.map(({ key }) => key).filter((key) => getPrintKeys(record).includes(key)); setWid(e.target.value); setSelectedPrintFields(defaults); changeWText(e, extraPrintFields, defaults); }} value={wid} type="text" name="w_num" id="w_num" className="bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 dark:bg-gray-600 dark:border-gray-500 dark:placeholder-gray-400 dark:text-white" required />
                    </div>
                    <div className="mb-4">
                      <button type="button" disabled={!getPrintRecord(wid)} onClick={() => setShowPrintFieldPicker(true)} className="rounded bg-zinc-700 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50">Choose print fields</button>
                      <p className="mt-2 text-xs text-gray-500 dark:text-gray-300">The original print fields are included by default. Add or remove other saved fields as needed.</p>
                    </div>
                    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <label className="text-sm font-medium text-gray-900 dark:text-white">Font size
                        <input aria-label="Print font size" type="text" inputMode="numeric" value={printCellSize} onChange={(event) => setPrintCellSize(event.target.value)} className={`mt-1 block w-full rounded-lg border bg-gray-50 p-2 text-gray-900 dark:bg-gray-600 dark:text-white ${printFontSetting.valid ? 'border-gray-300' : 'border-2 border-red-600'}`} />
                        {!printFontSetting.valid && <span role="alert" className="mt-1 block text-xs text-red-600">Enter a value between 0 and 100.</span>}
                      </label>
                      <label className="text-sm font-medium text-gray-900 dark:text-white">Cell vertical padding
                        <input aria-label="Cell vertical padding" type="text" inputMode="numeric" value={printCellPadding} onChange={(event) => setPrintCellPadding(event.target.value)} className={`mt-1 block w-full rounded-lg border bg-gray-50 p-2 text-gray-900 dark:bg-gray-600 dark:text-white ${printPaddingSetting.valid ? 'border-gray-300' : 'border-2 border-red-600'}`} />
                        {!printPaddingSetting.valid && <span role="alert" className="mt-1 block text-xs text-red-600">Enter a whole number between 0 and 10,000.</span>}
                      </label>
                      <label className="text-sm font-medium text-gray-900 dark:text-white">Cell left/right padding
                        <input aria-label="Cell left/right padding" type="text" inputMode="numeric" value={printHorizontalPadding} onChange={(event) => setPrintHorizontalPadding(event.target.value)} className={`mt-1 block w-full rounded-lg border bg-gray-50 p-2 text-gray-900 dark:bg-gray-600 dark:text-white ${printHorizontalPaddingSetting.valid ? 'border-gray-300' : 'border-2 border-red-600'}`} />
                        {!printHorizontalPaddingSetting.valid && <span role="alert" className="mt-1 block text-xs text-red-600">Enter a whole number between 0 and 10,000.</span>}
                      </label>
                    </div>
                    <div className="mb-4">
                      <span className="mb-2 block text-sm font-medium text-gray-900 dark:text-white">Cell text alignment</span>
                      <div className="inline-flex overflow-hidden rounded-lg border border-gray-300 dark:border-gray-500" role="group" aria-label="Cell text alignment">
                        {['left', 'center', 'right'].map((alignment) => (
                          <button key={alignment} type="button" aria-pressed={printAlignment === alignment} onClick={() => setPrintAlignment(alignment)} className={`px-4 py-2 text-sm capitalize ${printAlignment === alignment ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-600 dark:text-gray-200 dark:hover:bg-gray-500'}`}>
                            {alignment}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="mb-4">
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-sm font-medium text-gray-900 dark:text-white">Extra print details</label>
                        <button type="button" onClick={() => setExtraPrintFields([...extraPrintFields, { key: '', value: '' }])} className="text-sm text-blue-600 dark:text-blue-300">+ Add row</button>
                      </div>
                      {extraPrintFields.map((field, index) => (
                        <div key={index} className="flex gap-2 mb-2">
                          <input value={field.key} onChange={(e) => { const next = extraPrintFields.map((item, i) => i === index ? { ...item, key: e.target.value } : item); setExtraPrintFields(next); if (wid) changeWText({ target: { value: wid } }, next); }} placeholder="Key" className="min-w-0 w-5/12 p-2 border rounded dark:bg-gray-600 dark:text-white" />
                          <input value={field.value} onChange={(e) => { const next = extraPrintFields.map((item, i) => i === index ? { ...item, value: e.target.value } : item); setExtraPrintFields(next); if (wid) changeWText({ target: { value: wid } }, next); }} placeholder="Value" className="min-w-0 w-5/12 p-2 border rounded dark:bg-gray-600 dark:text-white" />
                          <button type="button" onClick={() => { const next = extraPrintFields.filter((_, i) => i !== index); setExtraPrintFields(next); if (wid) changeWText({ target: { value: wid } }, next); }} aria-label="Remove print detail" className="px-2 text-red-500">Remove</button>
                        </div>
                      ))}
                    </div>
                    <div>
                      <label for="w-text" className="block mb-2 text-sm font-medium text-gray-900 dark:text-white">Please verify the text</label>
                      <textarea value={printPreview} id="printDiv" className="bg-gray-50 h-44 border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 dark:bg-gray-600 dark:border-gray-500 dark:placeholder-gray-400 dark:text-white" >

                      </textarea>
                    </div>
                  </div>
                  <button type="button" onClick={handlePrint} disabled={!printSettingsValid} className="text-white bg-red-600 hover:bg-red-800 focus:ring-4 focus:outline-none focus:ring-red-300 dark:focus:ring-red-800 font-medium rounded-lg text-sm inline-flex items-center px-5 py-2.5 text-center mr-2 disabled:cursor-not-allowed disabled:opacity-50">
                    Print
                  </button>
                  <div id="printDiv" className='hidden'>
                    {printData}
                  </div>
                </div>
              </div>
            </div>
          </div>

            {showPrintFieldPicker && printModal && (
              <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="print-fields-title">
                <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl dark:bg-gray-700">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 id="print-fields-title" className="text-lg font-semibold text-gray-900 dark:text-white">Choose saved data fields</h2>
                    <button type="button" onClick={() => setShowPrintFieldPicker(false)} className="rounded px-3 py-1 text-gray-600 hover:bg-gray-200 dark:text-gray-200 dark:hover:bg-gray-600">Close</button>
                  </div>
                  <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">The original print fields are selected by default. Click any key to add or remove its row.</p>
                  <div className="flex max-h-72 flex-wrap gap-2 overflow-y-auto">
                    {getPrintKeys(getPrintRecord(wid)).map((key) => {
                      const included = selectedPrintFields.includes(key);
                      const label = DEFAULT_PRINT_FIELDS.find(({ key: defaultKey }) => defaultKey === key)?.label || key;
                      return <button key={key} type="button" aria-pressed={included} onClick={() => togglePrintField(key)} className={`rounded border px-3 py-2 text-sm ${included ? 'border-emerald-500 bg-emerald-700 text-white' : 'border-gray-400 bg-gray-200 text-gray-700'}`}>{included ? 'Included: ' : 'Add: '}{label}</button>;
                    })}
                  </div>
                </div>
              </div>
            )}
          <div className={`absolute flex justify-center items-center z-50 ${deleteModal ? "block" : 'hidden'} p-4 overflow-x-hidden overflow-y-auto md:inset-0 h-[calc(100%-1rem)] md:h-full`}>
            <div class="relative w-full h-full max-w-md md:h-auto">
              <div class="relative bg-white rounded-lg shadow dark:bg-gray-700">
                <button onClick={(e) => setDeleteModal(false)} type="button" class="absolute top-3 right-2.5 text-gray-400 bg-transparent hover:bg-gray-200 hover:text-gray-900 rounded-lg text-sm p-1.5 ml-auto inline-flex items-center dark:hover:bg-gray-800 dark:hover:text-white">
                  <svg aria-hidden="true" class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"></path></svg>
                  <span class="sr-only">Close modal</span>
                </button>
                <div class="p-6 text-center">
                  <svg aria-hidden="true" class="mx-auto mb-4 text-gray-400 w-14 h-14 dark:text-gray-200" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                  <h3 className="mb-5 text-lg font-normal text-gray-500 dark:text-gray-400">
                    {deleteIndex === "bulk" ? (
                      <>
                        Are you sure you want to delete <span className="font-bold">{selectedIds.length}</span> selected products?
                      </>
                    ) : (
                      <>
                        Are you sure you want to delete this product (SR_NO: <span className='font-bold text-xl'>{deleteIndex + 1}</span>)?
                      </>
                    )}
                  </h3>

                  <button onClick={(e) => deleteProduct(e)} type="button" class="text-white bg-red-600 hover:bg-red-800 focus:ring-4 focus:outline-none focus:ring-red-300 dark:focus:ring-red-800 font-medium rounded-lg text-sm inline-flex items-center px-5 py-2.5 text-center mr-2">
                    Yes, I'm sure
                  </button>
                  <button onClick={(e) => setDeleteModal(false)} type="button" class="text-gray-500 bg-white hover:bg-gray-100 focus:ring-4 focus:outline-none focus:ring-gray-200 rounded-lg border border-gray-200 text-sm font-medium px-5 py-2.5 hover:text-gray-900 focus:z-10 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-500 dark:hover:text-white dark:hover:bg-gray-600 dark:focus:ring-gray-600">No, cancel</button>
                </div>
              </div>
            </div>
          </div>


        </div>

      ) : (
        <Loading value='Deleting the data' />
      )}
    </div>
  )
}

export default DataSearch
