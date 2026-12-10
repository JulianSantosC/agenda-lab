import { csvCell, toCsv } from "../src/modules/reports/domain/csv";

describe("csvCell", () => {
  it("leaves plain text alone and writes nothing for null", () => {
    expect(csvCell("Torno")).toBe("Torno");
    expect(csvCell(null)).toBe("");
  });

  it("quotes text that has the separator, quotes or line breaks, and doubles the quotes", () => {
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell('dice "hola"')).toBe('"dice ""hola"""');
    expect(csvCell("línea 1\nlínea 2")).toBe('"línea 1\nlínea 2"');
  });

  it("keeps a comma inside the text without quoting, since the separator is a semicolon", () => {
    expect(csvCell("Torno, Corte")).toBe("Torno, Corte");
  });

    it("writes numbers with a decimal point, negatives included, and nothing for a non-finite number", () => {
    expect(csvCell(12)).toBe("12");
    expect(csvCell(20.6)).toBe("20.6");
    expect(csvCell(-18.9)).toBe("-18.9");
    expect(csvCell(Number.NaN)).toBe("");
  });

  it("neutralizes text that a spreadsheet would run as a formula", () => {
    expect(csvCell("=SUMA(A1:A2)")).toBe("'=SUMA(A1:A2)");
    expect(csvCell("+57 300")).toBe("'+57 300");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@usuario")).toBe("'@usuario");
    expect(csvCell("=1;2")).toBe("\"'=1;2\"");
  });
});

describe("toCsv", () => {
  it("starts with the byte order mark, separates with semicolons and ends rows with CRLF", () => {
    const content = toCsv(["Nombre", "Reservas"], [["Ana", 3], ["Luis; Pérez", null]]);
    expect(content).toBe("\uFEFFNombre;Reservas\r\nAna;3\r\n\"Luis; Pérez\";\r\n");
  });

  it("writes only the header when there are no rows", () => {
    expect(toCsv(["A", "B"], [])).toBe("\uFEFFA;B\r\n");
  });
});