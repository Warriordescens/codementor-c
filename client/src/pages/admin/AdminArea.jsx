import { useEffect } from 'react';
import { Users, UserCog, Wrench } from 'lucide-react';
import Navbar from '../../components/ui/Navbar';
import AccountsPage from './AccountsPage';
import MaintenancePage from './MaintenancePage';
import { t as tr } from '../../i18n';

const SECTIONS = ['cuentas', 'mantenimiento'];

export default function AdminArea({ segments, navigate }) {
  const section = segments[1] || 'cuentas';

  useEffect(() => {
    if (!SECTIONS.includes(section)) navigate('/admin/cuentas');
  }, [section, navigate]);

  const tabs = [
    { id: 'cuentas', label: tr('Cuentas'), href: '#/admin/cuentas', icon: UserCog },
    { id: 'mantenimiento', label: tr('Mantenimiento'), href: '#/admin/mantenimiento', icon: Wrench },
    { id: 'profesor', label: tr('Vista profesor'), href: '#/profesor/aula', icon: Users },
  ];

  return (
    <div className="bg-ide-grid min-h-screen pb-10">
      <Navbar tabs={tabs} activeTab={section} />
      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">
        {section === 'cuentas' && <AccountsPage />}
        {section === 'mantenimiento' && <MaintenancePage />}
      </main>
    </div>
  );
}
