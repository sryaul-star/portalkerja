import { db } from "../js/firebase-config.js";
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Daftar 6 dokumen pembayaran
const DOC = [
  ["pp", "Surat permohonan pembayaran"],
  ["in", "Faktur barang / invoice"],
  ["fp", "Faktur pajak"],
  ["sjm", "Surat jaminan mutu"],
  ["sp", "Surat keterangan perolehan"],
  ["co", "COO / COM"]
];

const L1 = [
  "Surat Pengantaran Barang/Surat Jalan",
  "Surat Permohonan Pengujian",
  "Form PG.751",
  "RDS Permohonan Pengujian",
  "Berita Acara Pengujian",
  "Dokumen Pengujian Barang",
  "Bukti Penerimaan Barang/Goods Receipt",
  "Berita Acara Serah Terima Barang",
  "Daftar Penerimaan Barang"
];

const L2 = [
  "Surat Permohonan Pembayaran",
  "Faktur Barang/Invoice",
  "Faktur Pajak",
  "Surat Jaminan Mutu/Quality Guarantee",
  "Surat Perolehan Barang/COO/COM",
  "Laporan Pajak 3 Bulan",
  "Surat PKP",
  "NPWP",
  "Surat Referensi Bank",
  "Purchase Order",
  "Copy Surat Perintah Kerja",
  "SKTD",
  "Realisasi"
];

const HD = [
  "NO RKS", "NAMA PENGADAAN",
  "NO SURAT PERMOHONAN PEMBAYARAN", "TGL SURAT",
  "FAKTUR BRG / INVOICE", "TGL FAKTUR BRG / INVOICE",
  "FAKTUR PAJAK", "TGL F PAJAK",
  "SURAT JAMINAN MUTU", "TGL SJM",
  "SRT PEROLEHAN", "TGL SRT PEROLEHAN",
  "COO/COM", "TGL COO/ COM",
  "JENIS", "NOMOR SPK/KONTRAK"
];

// Vendor yang pengirimannya difilter sesuai bulan pada nomor invoice. Tambah baris untuk vendor lain.
const RULE_BULAN = [
  { vendor: /KARYA GUNA/i, peng: /\bGAS\b/i }
];
const ROM = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

// Penyimpanan sementara di memori browser agar pindah menu terasa instan
let S = { items: [], inv: {} };
let META = {};
let userNames = {};
let cur = null;
let currentProfile = null;
let rootEl = null;
let unsubs = [];
let onSyncCallback = null;

// Antrean simpan otomatis agar pengetikan tetap mulus
const timers = {};
const queue = [];
let flushing = false;

// Fungsi bantu pemformatan teks, tanggal, dan rupiah
const E = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const sk = (id) => id.replace(/[^A-Za-z0-9_.@+-]/g, (c) => "~" + c.charCodeAt(0).toString(16) + "~");
const v = (x) => (x == null ? "" : String(x).trim());
const dt = (x) => (typeof x === "number" && x > 0 ? new Date(Math.round((x - 25569) * 864e5)).toISOString().slice(0, 10) : "");
const fd = (i) => (i ? i.split("-").reverse().join("/") : "-");
const rp = (n) => (typeof n === "number" ? "Rp " + n.toLocaleString("id-ID") : "-");
const nz = (x) => x || "-";
const filled = (id) => DOC.filter(([k]) => S.inv[id] && S.inv[id][k + "N"]).length;
const rows = (wb, n) => (wb.Sheets[n] ? XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" }) : []);

// Fungsi bantu filter pengiriman per bulan invoice
const ruleOn = (i) => RULE_BULAN.some((r) => r.vendor.test(i.vendor) && r.peng.test(i.peng));

function invMonth(i) {
  const iv = S.inv[i.id] || {};
  let m = 0;
  let y = 0;
  String(iv.inN || "")
    .toUpperCase()
    .split(/[\/\s]+/)
    .forEach((s) => {
      const r = ROM.indexOf(s);
      if (r >= 0 && !m) m = r + 1;
      if (/^20
