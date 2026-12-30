import { useEffect, useState } from 'react';
import { AdminPage } from './components/AdminPage';
import { GuestPage } from './components/GuestPage';

const BASE = import.meta.env.BASE_URL || '/';

function isAdminLocation(): boolean {
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash.replace(/^#/, '').replace(/\/+$/, '');
  const baseNoSlash = BASE.replace(/\/+$/, '');
  return (
    path === '/admin' ||
    path === `${baseNoSlash}/admin` ||
    path.endsWith('/admin') ||
    hash === '/admin'
  );
}

export default function App() {
  const [route, setRoute] = useState<'guest' | 'admin'>(() =>
    isAdminLocation() ? 'admin' : 'guest'
  );

  useEffect(() => {
    const syncRoute = () => {
      setRoute(isAdminLocation() ? 'admin' : 'guest');
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const navigateTo = (target: 'guest' | 'admin') => {
    if (target === 'admin') {
      try {
        window.history.pushState(null, '', `${BASE}admin`.replace(/\/+/g, '/'));
      } catch {
        window.location.hash = '#/admin';
      }
      setRoute('admin');
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else {
      try {
        window.history.pushState(null, '', BASE);
      } catch {
        window.location.hash = '#/';
      }
      setRoute('guest');
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  if (route === 'admin') {
    return <AdminPage onNavigateGuest={() => navigateTo('guest')} />;
  }

  return <GuestPage onNavigateAdmin={() => navigateTo('admin')} />;
}
