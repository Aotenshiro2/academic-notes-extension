// 11/12/2026, « Session 9 mars » sans images (Brice) : le Journal garde le
// contenu d'un bloc image sous forme de HTML (`<p><img src="https://...">`),
// alors que le Carnet attend l'adresse seule dans `content`. Revenue du
// Journal, la note posait ce HTML dans l'attribut src : image cassée, seul
// le texte « Image » restait. Les fichiers, eux, sont intacts sur le stockage.
// Pur : testé par tests/src-image.test.ts.

/** L'adresse d'une image depuis le contenu d'un bloc image : adresse seule, ou HTML qui contient un <img>. */
export function srcImage(contenu: string): string {
  const brut = (contenu ?? '').trim()
  if (!brut.startsWith('<')) return brut
  const m = brut.match(/<img[^>]+src\s*=\s*["']([^"']+)["']/i)
  if (!m) return brut
  return m[1].replace(/&amp;/g, '&')
}
