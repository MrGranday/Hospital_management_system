export type Role =
  | "super_admin"
  | "admin"
  | "doctor"
  | "nurse"
  | "receptionist"
  | "pharmacist"
  | "lab_tech"
  | "radiologist"
  | "accountant"
  | "inventory_manager";

export interface User {
  id: string;
  name: string;
  role: Role;
  email: string;
  avatar?: string;
  department?: string;
  roleLabel?: string;
}

export interface Patient {
  id: string;
  mrn: string;
  name: string;
  age: number;
  gender: "M" | "F";
  phone: string;
  email?: string;
  bloodType?: string;
  address?: string;
  registeredOn: string;
  lastVisit?: string;
  status: "active" | "admitted" | "discharged" | "critical";
  insurance?: { provider: string; coverage: number };
  allergies: string[];
  chronicConditions: string[];
  balance: number;
  avatarColor: string;
}

export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  room: string;
  status: "available" | "busy" | "off";
  patientsToday: number;
  rating: number;
  avatarColor: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  department: string;
  time: string;
  date: string;
  duration: number;
  status: "scheduled" | "checked-in" | "in-progress" | "completed" | "cancelled" | "no-show";
  reason: string;
  type: "new" | "follow-up" | "emergency";
}

export interface Medicine {
  id: string;
  name: string;
  generic: string;
  category: string;
  stock: number;
  minStock: number;
  unit: string;
  price: number;
  expiry: string;
  batch: string;
  manufacturer: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  paymentTerms: string;
  accountBalance: number;
  rating: number;
  status: "active" | "inactive" | "blocked";
  categories: string[];
}

export type BloodType = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-";
export const BLOOD_TYPES: BloodType[] = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export type BloodComponent = "whole_blood" | "rbc" | "plasma" | "platelets" | "cryoprecipitate";
export const BLOOD_COMPONENTS: { key: BloodComponent; label: string; shelfLife: number; unit: string }[] = [
  { key: "whole_blood", label: "Whole Blood", shelfLife: 35, unit: "ml" },
  { key: "rbc", label: "Red Blood Cells", shelfLife: 42, unit: "ml" },
  { key: "plasma", label: "Fresh Frozen Plasma", shelfLife: 365, unit: "ml" },
  { key: "platelets", label: "Platelets", shelfLife: 5, unit: "ml" },
  { key: "cryoprecipitate", label: "Cryoprecipitate", shelfLife: 365, unit: "units" },
];

export interface BloodBag {
  id: string;
  bagId: string;
  bloodType: BloodType;
  component: BloodComponent;
  volume: number;
  donorId?: string;
  donorName?: string;
  donationDate: string;
  expiryDate: string;
  batchNo: string;
  location: string;
  status: "available" | "reserved" | "transfused" | "discarded" | "expired";
  notes?: string;
}

export interface BloodDonor {
  id: string;
  name: string;
  bloodType: BloodType;
  age: number;
  gender: "M" | "F";
  phone: string;
  email?: string;
  address?: string;
  lastDonationDate?: string;
  totalDonations: number;
  status: "eligible" | "deferred" | "blocked";
  notes?: string;
  avatarColor: string;
}

export const BLOOD_COMPATIBILITY: Record<BloodType, BloodType[]> = {
  "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
  "O+": ["O+", "A+", "B+", "AB+"],
  "A-": ["A-", "A+", "AB-", "AB+"],
  "A+": ["A+", "AB+"],
  "B-": ["B-", "B+", "AB-", "AB+"],
  "B+": ["B+", "AB+"],
  "AB-": ["AB-", "AB+"],
  "AB+": ["AB+"],
};

export const DEPARTMENTS = [
  "Cardiology",
  "Neurology",
  "Pediatrics",
  "Orthopedics",
  "Gynecology",
  "Dermatology",
  "ENT",
  "Ophthalmology",
  "General Medicine",
  "Emergency",
];

export interface HospitalProfile {
  name: string;
  address: string;
  phone: string;
  email: string;
  taxId: string;
  currency: string;
  currencySymbol: string;
  timezone: string;
  fiscalYearStart: string;
}

export const DEFAULT_HOSPITAL_PROFILE: HospitalProfile = {
  name: "",
  address: "",
  phone: "",
  email: "",
  taxId: "",
  currency: "USD",
  currencySymbol: "$",
  timezone: "UTC",
  fiscalYearStart: "01-01",
};
