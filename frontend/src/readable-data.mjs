// Recover the indentation emitted by imported guidance without changing stored content.
// Values are always plain text; this is not an HTML or Markdown interpreter.
const normalize = (text) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/_/g, " ")
    .trim();
function field(text) {
  const match = /^([\p{L}][\p{L}\p{N} _()./%°-]{0,80}):\s*(.*)$/u.exec(text);
  return match && !/^(https?|ftp|mailto)$/i.test(match[1])
    ? { kind: "field", label: match[1], value: match[2], children: [] }
    : null;
}
export function parseOutline(text) {
  const root = [],
    stack = [{ indent: -1, children: root }];
  for (const raw of String(text || "")
    .replace(/\r\n?/g, "\n")
    .split("\n")) {
    if (!raw.trim()) continue;
    const line = raw.replace(/\t/g, "    "),
      indent = Math.min(48, line.length - line.trimStart().length),
      trimmed = line.trim();
    const bullet = /^(?:[•*-]|\d+[.)])\s+(.+)$/.exec(trimmed);
    let node;
    if (bullet) {
      const first = field(bullet[1].trim());
      node = {
        kind: "item",
        text: first ? "" : bullet[1].trim(),
        children: first ? [first] : [],
      };
    } else
      node = field(trimmed) || { kind: "text", text: trimmed, children: [] };
    while (stack.length > 1 && stack.at(-1).indent >= indent) stack.pop();
    stack.at(-1).children.push(node);
    stack.push({ indent, children: node.children });
  }
  return root;
}
export function rangeValue(node) {
  if (
    node.kind !== "field" ||
    node.value ||
    node.children.length !== 2 ||
    node.children.some(
      (x) => x.kind !== "field" || !x.value || x.children.length,
    )
  )
    return null;
  const lo = node.children.find((x) =>
      ["minimo", "min"].includes(normalize(x.label)),
    ),
    hi = node.children.find((x) =>
      ["maximo", "max"].includes(normalize(x.label)),
    );
  return lo && hi ? `${lo.value}–${hi.value}` : null;
}
export function tableColumns(nodes) {
  if (
    nodes.length < 2 ||
    nodes.some(
      (n) =>
        n.kind !== "item" ||
        n.text ||
        !n.children.length ||
        n.children.some((x) => x.kind !== "field" || x.children.length),
    )
  )
    return null;
  if (
    nodes.some(
      (n) => new Set(n.children.map((c) => c.label)).size !== n.children.length,
    )
  )
    return null;
  const columns = [
    ...new Set(nodes.flatMap((n) => n.children.map((x) => x.label))),
  ];
  return columns.length <= 8 ? columns : null;
}
const labels = {
  perfil: ["Perfil", "Profile"],
  objetivos: ["Objetivos", "Goals"],
  sexo: ["Sexo", "Sex"],
  edad: ["Edad", "Age"],
  "altura cm": ["Estatura (cm)", "Height (cm)"],
  "peso inicial kg": ["Peso inicial (kg)", "Starting weight (kg)"],
  "peso objetivo kg": ["Peso objetivo (kg)", "Target weight (kg)"],
  "imc inicial": ["IMC inicial", "Starting BMI"],
  "imc objetivo": ["IMC objetivo", "Target BMI"],
  "peso total a perder kg": [
    "Objetivo total de pérdida (kg)",
    "Total weight-loss goal (kg)",
  ],
  "nivel actividad": ["Nivel de actividad", "Activity level"],
  "tiempo sin entrenar": ["Tiempo sin entrenar", "Time without training"],
  "horas de sueno": ["Horas de sueño", "Sleep hours"],
  principal: ["Objetivo principal", "Main goal"],
  secundarios: ["Objetivos secundarios", "Secondary goals"],
  "perdida semanal orientativa kg": [
    "Pérdida semanal orientativa (kg)",
    "Reference weekly loss (kg)",
  ],
  "objetivo primeras 12 semanas kg": [
    "Objetivo de las primeras 12 semanas (kg)",
    "First 12-week goal (kg)",
  ],
  "desgarre abdominal": ["Desgarro abdominal", "Abdominal injury"],
  "fractura humero derecho": [
    "Fractura de húmero derecho",
    "Right humerus fracture",
  ],
  ubicacion: ["Ubicación", "Location"],
  antiguedad: ["Antigüedad", "Time since injury"],
  "recuperacion completa": ["Recuperación completa", "Full recovery"],
  "autorizacion medica general": [
    "Autorización médica general",
    "General medical clearance",
  ],
  "requiere valoracion especifica": [
    "Requiere valoración específica",
    "Specific assessment required",
  ],
  "hernia descartada": ["Hernia descartada", "Hernia ruled out"],
  "platina titanio": ["Platina de titanio", "Titanium plate"],
  "fractura consolidada": ["Fractura consolidada", "Fracture healed"],
  "movilidad completa": ["Movilidad completa", "Full mobility"],
  "dolor al levantar peso": ["Dolor al levantar peso", "Pain when lifting"],
  "autorizacion medica": ["Autorización médica", "Medical clearance"],
  "limite medico de carga kg": [
    "Límite médico de carga (kg)",
    "Medical load limit (kg)",
  ],
  "restricciones iniciales": [
    "Restricciones iniciales",
    "Initial restrictions",
  ],
  "condiciones para iniciar": [
    "Condiciones para iniciar",
    "Conditions for starting",
  ],
  "senales de alarma": ["Señales de alarma", "Warning signs"],
  "banco de ejercicios": ["Banco de ejercicios", "Exercise bench"],
  caminadora: ["Caminadora", "Treadmill"],
  "pelota de estabilidad": ["Pelota de estabilidad", "Stability ball"],
  "bandas elasticas": ["Bandas elásticas", "Resistance bands"],
  mancuernas: ["Mancuernas", "Dumbbells"],
  discos: ["Discos", "Weight plates"],
  cantidad: ["Cantidad", "Quantity"],
  "peso lb": ["Peso (lb)", "Weight (lb)"],
  "peso kg": ["Peso (kg)", "Weight (kg)"],
  minimo: ["Mínimo", "Minimum"],
  maximo: ["Máximo", "Maximum"],
};
export function dataLabel(raw, language = "es") {
  const key = normalize(raw);
  if (labels[key]) return labels[key][language === "es" ? 0 : 1];
  const clean = raw.replace(/_/g, " ").replace(/\s+/g, " ").trim();
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}
