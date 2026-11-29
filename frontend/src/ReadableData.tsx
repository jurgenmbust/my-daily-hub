import {
  parseOutline,
  rangeValue,
  tableColumns,
  dataLabel,
} from "./readable-data.mjs";
import "./readable-data.css";
type Node = {
  kind: string;
  label?: string;
  value?: string;
  text?: string;
  children: Node[];
};
export default function ReadableData({
  text,
  language = "es",
}: {
  text?: string | null;
  language?: string;
}) {
  const nodes = parseOutline(text) as Node[];
  const label = (value: string) => dataLabel(value, language);
  const value = (v?: string) => (
    <span
      className={
        /^(sí|si|no|sin especificar)$/i.test(v || "") ? "data-answer" : ""
      }
    >
      {v || "—"}
    </span>
  );
  function render(list: Node[], title?: string): React.ReactNode {
    const columns = tableColumns(list) as string[] | null;
    if (columns)
      return (
        <div
          className="readable-table-wrap"
          tabIndex={0}
          role="region"
          aria-label={
            title || (language === "es" ? "Datos del plan" : "Plan data")
          }
        >
          <table className="readable-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c} scope="col">
                    {label(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((item, i) => (
                <tr key={i}>
                  {columns.map((c) => (
                    <td key={c}>
                      {value(item.children.find((x) => x.label === c)?.value)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    const facts = list.filter(
      (n) =>
        n.kind === "field" && (!n.children.length || rangeValue(n) !== null),
    );
    const rest = list.filter((n) => !facts.includes(n));
    return (
      <>
        {facts.length > 0 && (
          <dl className="readable-facts">
            {facts.map((n, i) => (
              <div key={i}>
                <dt>{label(n.label!)}</dt>
                <dd>{value(rangeValue(n) ?? n.value)}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="readable-groups">
          {rest.map((n, i) => {
            if (n.kind === "field")
              return (
                <section
                  className={
                    "readable-group" +
                    (/alarma|urgente|detener|suspender/i.test(n.label!)
                      ? " attention"
                      : "")
                  }
                  key={i}
                >
                  <h4>{label(n.label!)}</h4>
                  {n.value && <p>{n.value}</p>}
                  {render(n.children, label(n.label!))}
                </section>
              );
            if (n.kind === "item") {
              // Consecutive bullets belong to one semantic list (rendered below).
              if (i > 0 && rest[i - 1].kind === "item") return null;
              const items = rest.slice(
                i,
                rest.findIndex((x, j) => j > i && x.kind !== "item") === -1
                  ? rest.length
                  : rest.findIndex((x, j) => j > i && x.kind !== "item"),
              );
              return (
                <ul className="readable-list" key={i}>
                  {items.map((item, j) => (
                    <li key={j}>
                      {item.text}
                      {item.children.length > 0 && render(item.children, title)}
                    </li>
                  ))}
                </ul>
              );
            }
            return (
              <div className="readable-prose" key={i}>
                <p>{n.text}</p>
                {n.children.length > 0 && render(n.children, title)}
              </div>
            );
          })}
        </div>
      </>
    );
  }
  return nodes.length ? (
    <div className="readable-data">{render(nodes)}</div>
  ) : null;
}
