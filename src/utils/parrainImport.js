// Lecture d'une liste de parrains collée depuis Excel / un CSV.
// Le format d'import est Nom, Prénom(s), Classe, Sexe ; les colonnes supplémentaires sont ignorées.
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const headerKey = (s) => norm(s).replace(/[^a-z0-9]/g, "");

const HEADER_KEYS = {
  nom: new Set(["nom", "noms", "lastname", "surname"]),
  prenoms: new Set(["prenom", "prenoms", "firstname", "givenname"]),
  classe: new Set(["classe", "filiere", "class", "serie"]),
  sexe: new Set(["sexe", "genre", "sex", "hf"]),
};

function splitLine(line, sep) {
  const out = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const toSexe = (v) => {
  const s = norm(v);
  if (/^(h|m|homme|garcon|masculin|male|g)$/.test(s)) return "H";
  if (/^(f|femme|fille|feminin|female)$/.test(s)) return "F";
  return "";
};
const toClasse = (v) => {
  const s = norm(v);
  if (/^(eco|economie|ecos|ge|gestion)/.test(s)) return "Eco";
  if (/^(math|maths|mathematiques|mathematique|mp|pc)/.test(s)) return "Math";
  return "";
};

// Renvoie les champs utilisés par l'API ; Contact et Chambre restent vides et ne sont pas importés.
export function parseParrains(raw) {
  const lines = String(raw || "").replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { rows: [], columns: [] };

  const firstLine = lines[0];
  const sep = ["\t", ";", ","].find((s) => firstLine.includes(s)) || "\t";
  const cells = lines.map((l) => splitLine(l, sep));
  const mapped = cells[0].map((cell) => Object.keys(HEADER_KEYS).find((key) => HEADER_KEYS[key].has(headerKey(cell))) || null);
  const hasHeader = mapped.includes("nom") && mapped.includes("classe") && mapped.includes("sexe");
  const order = hasHeader ? mapped : ["nom", "prenoms", "classe", "sexe"];
  const first = hasHeader ? 1 : 0;

  const rows = cells.slice(first).map((cellsInRow, i) => {
    const value = (key) => {
      const index = order.indexOf(key);
      return index < 0 ? "" : (cellsInRow[index] || "").trim();
    };
    const surname = value("nom");
    const givenNames = value("prenoms");
    const fullName = [surname, givenNames].filter(Boolean).join(" ");
    const row = {
      line: i + 1,
      Nom_Prenoms: fullName,
      Contact: "",
      Chambre: "",
      sexe: toSexe(value("sexe")),
      classe: toClasse(value("classe")),
    };
    row.error = !fullName ? "nom ou prénom manquant" : !row.sexe ? "sexe à corriger (H/F ou M)" : !row.classe ? "classe à corriger (Eco ou Math)" : "";
    return row;
  });

  return { rows, columns: ["nom", "prenoms", "classe", "sexe"] };
}

// Redimensionne une photo (côté le plus long : 800 px) et la renvoie en JPEG.
export function resizePhoto(file, max = 800) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * k);
      canvas.height = Math.round(img.naturalHeight * k);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Photo illisible."))), "image/jpeg", 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Ce fichier n'est pas une image lisible.")); };
    img.src = url;
  });
}
