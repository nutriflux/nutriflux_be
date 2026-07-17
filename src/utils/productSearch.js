const normalizeSearchText = (value = '') =>
  value
    .toString()
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');

const buildSearchTerms = ({ name, aliases = [], brand, category }) =>
  normalizeSearchText(
    [name, ...aliases, brand, category].filter(Boolean).join(' ')
  );

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = {
  buildSearchTerms,
  escapeRegex,
  normalizeSearchText,
};
