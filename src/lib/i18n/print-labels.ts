import type { PrintLanguage } from "@/lib/print/doctor-settings";

export type PrintLabelKey =
  | "prescription"
  | "patient"
  | "father"
  | "mrn"
  | "date"
  | "age"
  | "sex"
  | "weight"
  | "male"
  | "female"
  | "complaint"
  | "history"
  | "examination"
  | "diagnosis"
  | "tests"
  | "allergies"
  | "advice"
  | "followUp"
  | "medicines"
  | "dose"
  | "frequency"
  | "days"
  | "quantity"
  | "instruction"
  | "signatureStamp"
  | "department"
  | "license"
  | "phone"
  | "doctor"
  | "labReport"
  | "test"
  | "result"
  | "unit"
  | "normalRange"
  | "testRequest"
  | "technician"
  | "resultDate"
  | "category"
  | "billNo"
  | "billStatus"
  | "token"
  | "tokenNumber"
  | "status"
  | "fee"
  | "walkInSlip"
  | "receipt"
  | "total"
  | "discount"
  | "paid"
  | "balance"
  | "clearanceSlip"
  | "visit"
  | "bill"
  | "net"
  | "customer"
  | "payAtCashier"
  | "keepToken"
  | "cashierStamp"
  | "walkIn"
  | "investigation"
  | "morning"
  | "noon"
  | "night"
  | "asDirected"
  | "afterFood"
  | "beforeFood";

const LABELS: Record<PrintLanguage, Record<PrintLabelKey, string>> = {
  en: {
    prescription: "Prescription",
    patient: "Patient",
    father: "Father",
    mrn: "MRN",
    date: "Date",
    age: "Age",
    sex: "Sex",
    weight: "Weight",
    male: "Male",
    female: "Female",
    complaint: "Complaint",
    history: "History",
    examination: "Examination",
    diagnosis: "Diagnosis",
    tests: "Tests",
    allergies: "Allergies",
    advice: "Advice",
    followUp: "Follow-up",
    medicines: "Medicines",
    dose: "Dose",
    frequency: "Frequency",
    days: "Days",
    quantity: "Qty",
    instruction: "Instruction",
    signatureStamp: "Signature & Stamp",
    department: "Department",
    license: "License",
    phone: "Phone",
    doctor: "Doctor",
    labReport: "Lab & Radiology Report",
    test: "Test",
    result: "Result",
    unit: "Unit",
    normalRange: "Normal Range",
    testRequest: "Test Request Slip",
    technician: "Lab Technician",
    resultDate: "Result Date",
    category: "Category",
    billNo: "Bill No",
    billStatus: "Bill Status",
    token: "Appointment Token",
    tokenNumber: "Token Number",
    status: "Status",
    fee: "Fee",
    walkInSlip: "Walk-in Slip",
    receipt: "Payment Receipt",
    total: "Total",
    discount: "Discount",
    paid: "Paid",
    balance: "Balance",
    clearanceSlip: "Clearance Slip",
    visit: "Visit",
    bill: "Bill",
    net: "Net",
    customer: "Customer",
    payAtCashier: "Please pay at cashier",
    keepToken: "Please keep this token and pay the consultation fee at cashier.",
    cashierStamp: "Cashier Stamp",
    walkIn: "Walk-in",
    investigation: "Test / Investigation",
    morning: "Morning",
    noon: "Noon",
    night: "Night",
    asDirected: "As directed",
    afterFood: "After food",
    beforeFood: "Before food",
  },
  fa: {
    prescription: "نسخه",
    patient: "مریض",
    father: "نام پدر",
    mrn: "شماره مریض",
    date: "تاریخ",
    age: "عمر",
    sex: "جنس",
    weight: "وزن",
    male: "مرد",
    female: "زن",
    complaint: "شکایت",
    history: "سابقه",
    examination: "معاینه",
    diagnosis: "تشخیص",
    tests: "آزمایشات",
    allergies: "حساسیت",
    advice: "توصیه",
    followUp: "مراجعه بعدی",
    medicines: "ادویه",
    dose: "دوز",
    frequency: "تعداد در روز",
    days: "روزها",
    quantity: "تعداد",
    instruction: "دستورالعمل",
    signatureStamp: "امضا و مهر",
    department: "بخش",
    license: "جواز",
    phone: "تلفن",
    doctor: "داکتر",
    labReport: "گزارش لابراتوار و رادیولوژی",
    test: "آزمایش",
    result: "نتیجه",
    unit: "واحد",
    normalRange: "مقدار نارمل",
    testRequest: "برگه درخواست آزمایش",
    technician: "تخنیکي کارمند",
    resultDate: "تاریخ نتیجه",
    category: "نوعیت",
    billNo: "شماره بل",
    billStatus: "حالت بل",
    token: "نوبت",
    tokenNumber: "شماره نوبت",
    status: "حالت",
    fee: "فیس",
    walkInSlip: "بل سرپایی",
    receipt: "رسید پرداخت",
    total: "مجموع",
    discount: "تخفیف",
    paid: "پرداخت شده",
    balance: "باقی",
    clearanceSlip: "برگه تصفیه حساب",
    visit: "مراجعه",
    bill: "بل",
    net: "خالص",
    customer: "مشتری",
    payAtCashier: "لطفاً در صندوق پرداخت نمایید",
    keepToken: "لطفاً این نوبت را نگه دارید و فیس معاینه را در صندوق پرداخت کنید.",
    cashierStamp: "مهر صندوق",
    walkIn: "سرپایی",
    investigation: "آزمایش / معاینه",
    morning: "صبح",
    noon: "ظهر",
    night: "شب",
    asDirected: "طبق دستور",
    afterFood: "بعد از غذا",
    beforeFood: "قبل از غذا",
  },
  ps: {
    prescription: "نسخه",
    patient: "ناروغ",
    father: "د پلار نوم",
    mrn: "د ناروغ شمېره",
    date: "نېټه",
    age: "عمر",
    sex: "جنس",
    weight: "وزن",
    male: "نر",
    female: "ښځه",
    complaint: "شکایت",
    history: "مخینه",
    examination: "معاینه",
    diagnosis: "تشخیص",
    tests: "ازموینې",
    allergies: "حساسیت",
    advice: "سلا",
    followUp: "بل مراجعه",
    medicines: "درمل",
    dose: "ډوز",
    frequency: "ورځ کې ځله",
    days: "ورځې",
    quantity: "شمېر",
    instruction: "لارښوونه",
    signatureStamp: "لاسلیک او مهر",
    department: "څانګه",
    license: "جواز",
    phone: "تلیفون",
    doctor: "ډاکټر",
    labReport: "د لابراتوار او رادیولوژي راپور",
    test: "ازموینه",
    result: "نتیجه",
    unit: "واحد",
    normalRange: "نارمل کچه",
    testRequest: "د ازموینې غوښتنلیک",
    technician: "تخنیکي کارکوونکی",
    resultDate: "د نتیجې نېټه",
    category: "ډول",
    billNo: "د بل شمېره",
    billStatus: "د بل حالت",
    token: "نوبت",
    tokenNumber: "د نوبت شمېره",
    status: "حالت",
    fee: "فیس",
    walkInSlip: "سرپایی بل",
    receipt: "د تادیې رسید",
    total: "ټول",
    discount: "تخفیف",
    paid: "تادیه شوی",
    balance: "پاتې",
    clearanceSlip: "د تصفیې پاڼه",
    visit: "مراجعه",
    bill: "بل",
    net: "خالص",
    customer: "پیرودونکی",
    payAtCashier: "مهرباني وکړئ په صندوق کې تادیه وکړئ",
    keepToken: "مهرباني وکړئ دا نوبت وساتئ او د معاینې فیس په صندوق کې تادیه کړئ.",
    cashierStamp: "د صندوق مهر",
    walkIn: "سرپایی",
    investigation: "ازموینه / معاینه",
    morning: "سهار",
    noon: "غرمه",
    night: "شپه",
    asDirected: "لکه څنګه چې لارښوونه شوې",
    afterFood: "د خوړو وروسته",
    beforeFood: "د خوړو مخکې",
  },
};

export function printLabel(lang: PrintLanguage, key: PrintLabelKey): string {
  return LABELS[lang]?.[key] ?? LABELS.en[key];
}

export function isRtlPrintLanguage(lang: PrintLanguage): boolean {
  return lang === "fa" || lang === "ps";
}

export function printFrequency(frequency: string, lang: PrintLanguage): string {
  if (lang === "en") return frequency;
  const map: Record<string, PrintLabelKey> = {
    Morning: "morning",
    Noon: "noon",
    Night: "night",
    "As directed": "asDirected",
  };
  return frequency
    .split("+")
    .map((part) => part.trim())
    .map((part) => (map[part] ? printLabel(lang, map[part]) : part))
    .join(" + ");
}

export function printInstruction(instruction: string, lang: PrintLanguage): string {
  if (lang === "en") return instruction;
  if (instruction === "After food") return printLabel(lang, "afterFood");
  if (instruction === "Before food") return printLabel(lang, "beforeFood");
  return instruction;
}
