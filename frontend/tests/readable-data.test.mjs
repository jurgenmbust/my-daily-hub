import test from "node:test";
import assert from "node:assert/strict";
import {
  parseOutline,
  tableColumns,
  rangeValue,
  dataLabel,
} from "../src/readable-data.mjs";
test("profile fields and reference ranges retain values, zero and unknown distinctions", () => {
  const nodes = parseOutline(
    "perfil:\n  edad: 35\n  peso inicial kg: 80\n  autorizacion medica: Sin especificar\nobjetivos:\n  principal: Mantener actividad\n  perdida semanal orientativa kg:\n    minimo: 0\n    maximo: 0.5",
  );
  assert.equal(nodes[0].children[0].value, "35");
  assert.equal(nodes[0].children[2].value, "Sin especificar");
  assert.equal(rangeValue(nodes[1].children[1]), "0–0.5");
  assert.equal(dataLabel("peso inicial kg"), "Peso inicial (kg)");
  assert.equal(dataLabel("autorizacion medica", "en"), "Medical clearance");
});
test("flattened equipment objects form table rows without mixing weights between objects", () => {
  const nodes = parseOutline(
    "mancuernas:\n  •     cantidad: 2\n    peso lb: 5\n    peso kg: 2.27\n  •     cantidad: 4\n    peso kg: 8",
  );
  const rows = nodes[0].children;
  assert.deepEqual(tableColumns(rows), ["cantidad", "peso lb", "peso kg"]);
  assert.deepEqual(
    rows.map((n) => n.children.map((c) => c.value)),
    [
      ["2", "5", "2.27"],
      ["4", "8"],
    ],
  );
  assert.equal(
    rows[1].children.find((c) => c.label === "peso lb"),
    undefined,
  );
});
test("restrictions and prose are kept as plain text, including links and literal HTML", () => {
  const text =
    "Indicaciones:\n  • Primera indicación\n  • Segunda: conservar el texto\nhttps://example.com/info\n<img src=x onerror=alert(1)>\n12:30 horario";
  const nodes = parseOutline(text);
  assert.equal(nodes[0].children.length, 2);
  assert.equal(nodes[0].children[1].children[0].label, "Segunda");
  assert.equal(nodes[1].kind, "text");
  assert.equal(nodes[1].text, "https://example.com/info");
  assert.equal(nodes[2].text, "<img src=x onerror=alert(1)>");
  assert.equal(nodes[3].text, "12:30 horario");
  assert.equal(tableColumns(nodes[0].children), null);
  assert.equal(
    rangeValue({
      kind: "field",
      value: "",
      children: [{ kind: "field", label: "minimo", value: "0", children: [] }],
    }),
    null,
  );
  assert.deepEqual(parseOutline(null), []);
});
