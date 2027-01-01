const NUMBERED = String.raw`(?:\d{1,3}|[ivxlcdm]{1,8}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty(?:[- ]\w+)?|the \w+)`;
const HEADING = new RegExp(
  String.raw`^(?:(?:chapter|part|book|volume|act|scene|letter|stave|bölüm|kısım|kisim|cilt|kapitel|chapitre|capítulo)\s+${NUMBERED}\b.{0,70}` +
  String.raw`|(?:\d{1,3}|[\p{L}]+)\.?\s+(?:bölüm|kısım)\b.{0,60}` +
  String.raw`|(?:prologue|epilogue|preface|foreword|introduction|afterword|önsöz|sonsöz|giriş|prolog|epilog)[.:]?)$`, 'iu');

export function isHeading(line: string): boolean {
  return line.length <= 90 && HEADING.test(line.trim());
}
