// Trava de acesso do site Caso Encerrado.
// Só deixa entrar quem tem um código válido (lista guardada no Edge Config da Vercel).
// Não precisa mexer neste arquivo: os códigos são cadastrados fora do site.

export const config = {
  // Vale para todas as páginas, menos a tela de entrada.
  matcher: '/((?!entrar\\.html|favicon\\.ico).*)',
};

const COOKIE = 'acesso_ce';
const DURACAO = 60 * 60 * 24 * 365; // o código fica lembrado no aparelho por 1 ano

function seguir() {
  return new Response(null, { headers: { 'x-middleware-next': '1' } });
}

function irPara(destino, cookie) {
  const headers = new Headers({ Location: destino });
  if (cookie !== undefined) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 302, headers });
}

function limpar(codigo) {
  return String(codigo || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

function lerCookie(request, nome) {
  const todos = request.headers.get('cookie') || '';
  for (const parte of todos.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nome) return decodeURIComponent(v.join('='));
  }
  return '';
}

async function codigoValido(codigo) {
  if (!codigo || codigo.length < 4 || codigo.length > 60) return false;
  const conexao = process.env.EDGE_CONFIG;
  if (!conexao) return false;
  const u = new URL(conexao);
  const id = u.pathname.replace(/^\//, '');
  const token = u.searchParams.get('token');
  const r = await fetch(
    `https://edge-config.vercel.com/${id}/item/${encodeURIComponent(codigo)}?token=${token}`,
    { cache: 'no-store' }
  );
  if (!r.ok) return false;
  const item = await r.json().catch(() => null);
  return !!item && item.ativo !== false;
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const doLink = limpar(url.searchParams.get('c'));

  // 1) Chegou pelo link da compra (…/?c=CODIGO)
  if (doLink) {
    if (await codigoValido(doLink)) {
      url.searchParams.delete('c');
      const cookie = `${COOKIE}=${encodeURIComponent(doLink)}; Path=/; Max-Age=${DURACAO}; HttpOnly; Secure; SameSite=Lax`;
      return irPara(url.pathname + (url.search || ''), cookie);
    }
    return irPara('/entrar.html?erro=invalido');
  }

  // 2) Já entrou antes neste aparelho
  const salvo = limpar(lerCookie(request, COOKIE));
  if (salvo) {
    if (await codigoValido(salvo)) return seguir();
    const apagar = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
    return irPara('/entrar.html?erro=bloqueado', apagar);
  }

  // 3) Sem código: vai para a tela de entrada
  return irPara('/entrar.html');
}
