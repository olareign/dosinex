import { createElement as h } from "react";
import { Document, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";

/*
 * CVs laid out the way people's real CVs are, as PDFs, for the import tests. Each one is a layout that went wrong
 * before (a sidebar design, a name in two big lines, letter-spaced headings, "SURNAME, First" with a title). The people
 * and companies are made up.
 */

const s = StyleSheet.create({
  page: { padding: 36, fontSize: 10, fontFamily: "Helvetica" },
  h: { fontSize: 12, marginTop: 10, marginBottom: 4, fontFamily: "Helvetica-Bold" },
});
const T = (t: string, style: object = {}) => h(Text, { style: style as never }, t);
const row = (left: string, right: string) =>
  h(View, { style: { flexDirection: "row", justifyContent: "space-between" } }, T(left), T(right));
const pdf = async (page: ReturnType<typeof h>) => new Uint8Array(await renderToBuffer(h(Document, null, page)));

/** A Canva-style CV: a dark sidebar with contact details and skills, the story in the main column. */
export const twoColumnCv = () =>
  pdf(
    h(
      Page,
      { size: "A4", style: { flexDirection: "row", fontSize: 10, fontFamily: "Helvetica" } },
      h(
        View,
        { style: { width: 170, backgroundColor: "#1e3a5f", color: "#fff", padding: 18 } },
        T("CONTACT", { fontFamily: "Helvetica-Bold", marginBottom: 6 }),
        T("Abuja, Nigeria"),
        T("+234 809 111 2233"),
        T("chidi.okafor@example.com"),
        T("linkedin.com/in/chidiokafor"),
        T("SKILLS", { fontFamily: "Helvetica-Bold", marginTop: 14, marginBottom: 6 }),
        T("Site supervision"),
        T("AutoCAD"),
        T("Road construction"),
        T("Quantity surveying"),
        T("LANGUAGES", { fontFamily: "Helvetica-Bold", marginTop: 14, marginBottom: 6 }),
        T("English"),
        T("Igbo"),
      ),
      h(
        View,
        { style: { flex: 1, padding: 24 } },
        T("CHIDI OKAFOR", { fontSize: 24, fontFamily: "Helvetica-Bold" }),
        T("Civil Engineer", { fontSize: 13, marginBottom: 10 }),
        T("PROFILE", s.h),
        T("Civil engineer with nine years on roads and drainage across Enugu and Anambra."),
        T("EXPERIENCE", s.h),
        T("Lead Site Engineer"),
        T("Enugu State Roads | 2021 - Present"),
        T("Supervised a 6.2 km road rehabilitation with a crew of 40."),
        T("Site Engineer"),
        T("Awka Civil Works | 2017 - 2021"),
        T("Built culverts and side drains on three road sections."),
        T("EDUCATION", s.h),
        T("B.Eng Civil Engineering"),
        T("University of Nigeria, Nsukka | 2011 - 2016"),
      ),
    ),
  );

/** A name set in two big lines, letter-spaced headings and right-aligned dates. */
export const splitNameCv = () =>
  pdf(
    h(
      Page,
      { size: "A4", style: s.page },
      T("TOLULOPE", { fontSize: 30, fontFamily: "Helvetica-Bold" }),
      T("BANKOLE", { fontSize: 30, fontFamily: "Helvetica-Bold", marginBottom: 4 }),
      T("B A C K E N D   E N G I N E E R", { fontSize: 11, marginBottom: 6 }),
      T("Ibadan, Oyo State  ·  tolu.b@example.com  ·  0803 222 4455"),
      T("E X P E R I E N C E", s.h),
      row("Backend Engineer — Kudi Payments", "Jan 2022 – Present"),
      T("Built a collections API serving two million requests a day."),
      row("Software Developer — Logistics Co", "Mar 2020 – Dec 2021"),
      T("E D U C A T I O N", s.h),
      row("B.Sc Computer Science, Obafemi Awolowo University", "2015 – 2019"),
    ),
  );

/** "Engr. SURNAME, First" with post-nominals on the title line: the name used to land in the location box. */
export const surnameFirstCv = () =>
  pdf(
    h(
      Page,
      { size: "A4", style: s.page },
      T("Engr. OKONKWO, Emeka J.", { fontSize: 18 }),
      T("Structural Engineer, MNSE"),
      T("Port Harcourt, Rivers State"),
      T("emeka.okonkwo@example.com  |  +2348031234567"),
      T("CAREER OBJECTIVE", s.h),
      T("To deliver safe, economical structures for public and private clients."),
      T("PROFESSIONAL EXPERIENCE", s.h),
      T("Rivers State Ministry of Works, Port Harcourt"),
      T("Senior Structural Engineer   2018 – Date"),
      T("Designed 14 bridges and culverts."),
      T("ACADEMIC QUALIFICATIONS", s.h),
      T("M.Eng Structural Engineering – University of Port Harcourt (2016)"),
      T("B.Eng Civil Engineering – Rivers State University (2012)"),
    ),
  );

/** A short single-column CV with a certificate written "ACA, Issuing body Year". */
export const plainCv = () =>
  pdf(
    h(
      Page,
      { size: "A4", style: s.page },
      T("Adaeze Nwosu", { fontSize: 20 }),
      T("Chartered Accountant"),
      T("Lagos, Nigeria | adaeze.nwosu@example.com | +234 803 555 0101"),
      T("PROFESSIONAL SUMMARY", s.h),
      T("Accountant with seven years in audit and IFRS reporting for manufacturing groups."),
      T("WORK EXPERIENCE", s.h),
      T("Finance Lead, Delta Foods Ltd   2021 – Present"),
      T("• Led group consolidation for four subsidiaries."),
      T("Audit Senior, Brightwater & Co   2017 – 2021"),
      T("EDUCATION", s.h),
      T("BSc Accounting, University of Lagos   2012 – 2016"),
      T("CERTIFICATIONS", s.h),
      T("ACA, Institute of Chartered Accountants of Nigeria 2019"),
    ),
  );

/** A PDF with no text at all: what a flattened Photoshop or Canva export looks like to a text reader. */
export const pictureOnlyCv = () =>
  pdf(h(Page, { size: "A4" }, h(View, { style: { margin: 40, width: 300, height: 120, backgroundColor: "#1e3a5f" } })));
