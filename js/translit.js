// Uzbek Cyrillic -> Latin transliterator (lightweight, context-aware for е/ц)
window.uzCyrToLat = function (text) {
  if (!text) return '';

  const map = {
    'а': 'a', 'А': 'A',
    'б': 'b', 'Б': 'B',
    'в': 'v', 'В': 'V',
    'г': 'g', 'Г': 'G',
    'д': 'd', 'Д': 'D',
    'ё': 'yo', 'Ё': 'Yo',
    'ж': 'j', 'Ж': 'J',
    'з': 'z', 'З': 'Z',
    'и': 'i', 'И': 'I',
    'й': 'y', 'Й': 'Y',
    'к': 'k', 'К': 'K',
    'л': 'l', 'Л': 'L',
    'м': 'm', 'М': 'M',
    'н': 'n', 'Н': 'N',
    'о': 'o', 'О': 'O',
    'п': 'p', 'П': 'P',
    'р': 'r', 'Р': 'R',
    'с': 's', 'С': 'S',
    'т': 't', 'Т': 'T',
    'у': 'u', 'У': 'U',
    'ф': 'f', 'Ф': 'F',
    'х': 'x', 'Х': 'X',
    'ч': 'ch', 'Ч': 'Ch',
    'ш': 'sh', 'Ш': 'Sh',
    'ъ': 'ʼ', 'Ъ': 'ʼ',
    'ь': '', 'Ь': '',
    'э': 'e', 'Э': 'E',
    'ю': 'yu', 'Ю': 'Yu',
    'я': 'ya', 'Я': 'Ya',
    'ў': 'oʻ', 'Ў': 'Oʻ',
    'қ': 'q', 'Қ': 'Q',
    'ғ': 'gʻ', 'Ғ': 'Gʻ',
    'ҳ': 'h', 'Ҳ': 'H'
  };

  const vowels = 'аеёиоуэюяўАЕЁИОУЭЮЯЎъьЪЬ';
  const letters = /[А-Яа-яЎўҚқҒғҲҳ]/;

  // Handle special combo "сҳ" -> keep safe
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const prev = i > 0 ? text[i - 1] : '';

    if (ch === 'е' || ch === 'Е') {
      const startOfWord = !prev || !letters.test(prev) || vowels.includes(prev);
      if (startOfWord) {
        out += ch === 'Е' ? 'Ye' : 'ye';
      } else {
        out += ch === 'Е' ? 'E' : 'e';
      }
      continue;
    }

    if (ch === 'ц' || ch === 'Ц') {
      const afterVowel = prev && vowels.includes(prev);
      if (afterVowel) {
        out += ch === 'Ц' ? 'Ts' : 'ts';
      } else {
        out += ch === 'Ц' ? 'S' : 's';
      }
      continue;
    }

    out += map[ch] !== undefined ? map[ch] : ch;
  }

  return out;
};
