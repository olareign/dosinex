/** Files people may upload to an assessment, and the largest size. Kept small: they are stored in the database. */
export const FILE_MAX_BYTES = 4 * 1024 * 1024;

export const FILE_TYPES: Record<string, string> = {
  "application/pdf": "PDF",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
  "application/msword": "Word",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel",
  "application/vnd.ms-excel": "Excel",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PowerPoint",
  "text/csv": "CSV",
  "text/plain": "Text",
  "image/png": "Image",
  "image/jpeg": "Image",
};

export const FILE_ACCEPT = Object.keys(FILE_TYPES).join(",");

/** A safe download name: letters, digits, dots, dashes and spaces only. */
export const safeName = (name: string): string => name.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "file";
