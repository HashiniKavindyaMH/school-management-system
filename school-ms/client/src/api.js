// sessionStorage keeps each browser tab signed in separately and clears on close.
export const session = {
  get: () => JSON.parse(sessionStorage.getItem('session') || 'null'),
  set: (value) => sessionStorage.setItem('session', JSON.stringify(value)),
  clear: () => sessionStorage.removeItem('session'),
};

// applicantToken is used by the public admission page, which has no user session.
export async function api(path, method = 'GET', body, applicantToken) {
  const token = applicantToken || session.get()?.token;
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login' && !path.startsWith('/admission/')) {
    session.clear();
    window.location.assign('/');
  }
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
