import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { KoraLogo } from './KoraLogo';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/overview', label: 'Overview' },
  { to: '/drive', label: 'Placement Drive' },
  { to: '/interview', label: 'Direct Interview' },
  { to: '/profile', label: 'Profile & Results' },
];

export function Navbar({ minimalAuthMode = null, onSwitchAuthMode = null }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/auth');
  };

  const initial = (user?.fullName || 'K').trim().charAt(0).toUpperCase();
  const firstName = (user?.fullName || '').trim().split(' ')[0];

  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-[#F7F7F5]/90 border-b border-black/[0.06] print:hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate(user ? '/overview' : '/auth')}
          className="cursor-pointer focus:outline-none shrink-0"
        >
          <KoraLogo />
        </button>

        {user ? (
          <>
            <nav className="hidden md:flex items-center gap-1 bg-black/[0.035] p-1 rounded-full border border-black/[0.05]">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors duration-150 ${
                      isActive
                        ? 'bg-[#111317] text-[#F7F7F5] shadow-xs'
                        : 'text-[#686762] hover:text-[#111317]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="hidden md:flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white border border-black/[0.08] hover:border-black/20 transition-colors cursor-pointer"
                title="View profile & results"
              >
                <span className="w-6 h-6 rounded-full bg-[#111317] text-[#F7F7F5] text-[11px] font-semibold flex items-center justify-center">
                  {initial}
                </span>
                <span className="text-xs font-medium text-[#111317]">{firstName}</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#686762] hover:text-[#C85A32] transition-colors cursor-pointer px-2 py-1"
                title="Log out"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log out</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="md:hidden p-2 rounded-xl border border-black/10 bg-white text-[#111317]"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSwitchAuthMode?.('login')}
              className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                minimalAuthMode === 'login'
                  ? 'bg-[#111317] text-[#F7F7F5]'
                  : 'text-[#686762] hover:text-[#111317]'
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onSwitchAuthMode?.('signup')}
              className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                minimalAuthMode === 'signup'
                  ? 'bg-[#111317] text-[#F7F7F5]'
                  : 'text-[#686762] hover:text-[#111317]'
              }`}
            >
              Sign up
            </button>
          </div>
        )}
      </div>

      {/* Mobile navigation drawer */}
      {user && mobileOpen && (
        <div className="md:hidden border-t border-black/5 bg-[#F7F7F5]/95 backdrop-blur-md px-4 py-3 space-y-1.5">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `block w-full px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#111317] text-[#F7F7F5]'
                    : 'text-[#52524E] hover:bg-black/5'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              handleLogout();
            }}
            className="block w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium text-[#C85A32] hover:bg-[#C85A32]/10"
          >
            Log out
          </button>
        </div>
      )}
    </header>
  );
}
