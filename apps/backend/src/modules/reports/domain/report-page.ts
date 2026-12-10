import { BadRequestException } from "@nestjs/common";

// Paging and text-search helpers shared by the report lists.
export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;
const MAX_PAGE = 10_000;
const MAX_SEARCH_LENGTH = 100;

// Query-string values arrive as text, so they are parsed here and rejected with a Spanish message when invalid.
export function parsePage(page?: string, pageSize?: string) {
  const number = page === undefined ? 1 : Number(page);
  const size = pageSize === undefined ? DEFAULT_PAGE_SIZE : Number(pageSize);
  if (!Number.isInteger(number) || number < 1 || number > MAX_PAGE) throw new BadRequestException("Seleccione una página válida.");
  if (!Number.isInteger(size) || size < 1 || size > MAX_PAGE_SIZE) {
    throw new BadRequestException(`El tamaño de página debe estar entre 1 y ${MAX_PAGE_SIZE}.`);
  }
  return { page: number, pageSize: size, limit: size, offset: (number - 1) * size };
}

// A blank search means no filter.
export function cleanSearch(value?: string) {
  const text = value?.trim();
  if (!text) return null;
  if (text.length > MAX_SEARCH_LENGTH) throw new BadRequestException(`El texto de búsqueda no puede superar ${MAX_SEARCH_LENGTH} caracteres.`);
  return text;
}