import { currentPath } from "./site";

export const api = "https://fpt-team-news.ftc-arena-3e822f1e7ce2.workers.dev";
export type Article = {
  id: string; title: string; content: string; imageUrl: string;
  published: number; createdAt: number; season: string; source: string;
};
export async function news<T>(path: string, token = "", body?: unknown): Promise<T> {
  const headers = new Headers();
  if (token) headers.set("Authorization", "Bearer " + token);
  if (body) headers.set("Content-Type", "application/json");
  const response = await fetch(api + path, {
    headers, method: body ? "POST" : "GET", body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw Error(response.status === 403 ? "Tài khoản chưa được cấp quyền quản trị." :
    response.status === 401 ? "Vui lòng đăng nhập lại." : "Không thể xử lý yêu cầu. Hãy thử lại.");
  return response.json();
}
export function countVisits() {
  let last = "";
  function track() {
    const path = currentPath();
    if (path.startsWith("/admin")) return;
    const page = (path.startsWith("/posts/") || (path === "/posts" && new URLSearchParams(location.search).has("article"))) ? "Article" : path === "/posts" ? "Posts" :
      path === "/pricing" ? "Pricing" : path === "/simulator" || location.hash === "#resources/simulator" ? "Simulator" :
      location.hash === "#resources/mechanical" ? "Mechanical" : location.hash === "#resources/programme" ? "Programme" : "Home";
    if (page === last) return;
    last = page;
    news("/view", "", {page}).catch(() => {});
  }
  track();
  window.addEventListener("hashchange", track);
}
