import React from 'react';
import { ClipboardList, User, Dumbbell, ChartNoAxesColumnIncreasing } from 'lucide-react';

const CyberNav = ({ currentView, setView }) => {
  const navItems = [
    { id: 'workout', label: 'Treinar', icon: Dumbbell },
    { id: 'manage', label: 'Fichas', icon: ClipboardList },
    { id: 'stats', label: 'Evolução', icon: ChartNoAxesColumnIncreasing },
    { id: 'profile', label: 'Perfil', icon: User },
  ];

  return (
    <nav aria-label="Navegação principal" className="solo-bottom-nav fixed bottom-0 left-0 right-0 z-[100] border-t border-border bg-card/95 px-1 pb-[calc(0.65rem+env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl sm:px-6">
      
      <div className="mx-auto flex max-w-md items-center justify-around gap-1">
        {navItems.map((item) => {
          const isActive = currentView === item.id ||
            (currentView === 'history' && item.id === 'stats') ||
            (currentView === 'importer' && item.id === 'manage');
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`nav-item touch-target relative flex min-w-16 flex-col items-center gap-1 rounded-xl px-1 outline-none tap-highlight-transparent focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card ${isActive ? 'text-primary' : 'text-muted'}`}
            >
              
              <Icon aria-hidden="true" size={22} strokeWidth={isActive ? 2.5 : 1.75} />
              <span className="text-xs font-semibold">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default CyberNav;
