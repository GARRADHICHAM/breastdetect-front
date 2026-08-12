import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '../context/AuthContext';
import { useRouter } from 'next/router';
import {
  LayoutDashboard,
  Target,
  Brain,
  History,
  LogOut,
  User,
  Bell,
  Settings,
  ChevronDown,
  Activity
} from 'lucide-react';
import ProfileSettingsModal from './ProfileSettingsModal'; // Import the modal

export default function Header() {
  const { logout } = useAuth();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  const logoutClick = () => {
    logout();
  };

  const router = useRouter();
  const [currentPath, setCurrentPath] = useState('');

  useEffect(() => {
    setCurrentPath(router.pathname);
    console.log('Current path:', router.pathname);
  }, [router]);

  // Load user data from localStorage
  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = () => {
    try {
      const userData = localStorage.getItem('userData');
      if (userData) {
        const parsedUserData = JSON.parse(userData);
        // Transform the userData to match component expectations
        setCurrentUser({
          name: parsedUserData.full_name || parsedUserData.username || "User",
          email: parsedUserData.email || "user@example.com",
          role: parsedUserData.username?.startsWith('dr_') ? "Doctor" : "User",
          username: parsedUserData.username,
          id: parsedUserData._id,
          created_at: parsedUserData.created_at,
          disabled: parsedUserData.disabled,
          avatar: null // Add avatar URL here if you have one
        });
      } else {
        // Fallback user data if localStorage is empty
        setCurrentUser({
          name: "Guest User",
          email: "guest@example.com",
          role: "User",
          username: "guest",
          avatar: null
        });
      }
    } catch (error) {
      console.error('Error loading user data from localStorage:', error);
      // Fallback user data in case of error
      setCurrentUser({
        name: "Guest User",
        email: "guest@example.com",
        role: "User",
        username: "guest",
        avatar: null
      });
    }
  };

  // Handle user data update from modal
  const handleUserUpdate = (updatedUserData) => {
    const transformedUser = {
      name: updatedUserData.full_name || updatedUserData.username || "User",
      email: updatedUserData.email || "user@example.com",
      role: updatedUserData.username?.startsWith('dr_') ? "Doctor" : "User",
      username: updatedUserData.username,
      id: updatedUserData._id,
      created_at: updatedUserData.created_at,
      disabled: updatedUserData.disabled,
      avatar: null
    };
    setCurrentUser(transformedUser);
  };

  // Don't render until user data is loaded
  if (!currentUser) {
    return (
      <header className="bg-white/80 backdrop-blur-sm border-b border-slate-200 sticky top-0 z-50">
        <div className="container mx-auto px-6 py-3">
          <div className="flex items-center justify-center">
            <div className="animate-pulse text-sm text-slate-400">Loading...</div>
          </div>
        </div>
      </header>
    );
  }

  const notifications = [
    { id: 1, message: "New annotation assignment", time: "5 min ago", unread: true },
    { id: 2, message: "Quality review completed", time: "1 hour ago", unread: true },
    { id: 3, message: "System maintenance scheduled", time: "2 hours ago", unread: false },
  ];

  const unreadCount = notifications.filter(n => n.unread).length;

  // Helper function to get user initials
  const getUserInitials = (name) => {
    if (!name) return 'GU';
    return name.split(' ').map(n => n[0]).join('').toUpperCase();
  };

  const NavigationLink = ({ href, icon: Icon, children, isActive }) => (
    <Link
      href={href}
      className={`
        relative flex items-center gap-2 px-4 py-2 rounded-full font-medium text-sm transition-colors duration-150
        ${isActive
          ? 'bg-indigo-600 text-white shadow-sm'
          : 'text-slate-600 hover:text-indigo-600 hover:bg-indigo-50'
        }
      `}
    >
      <Icon className="w-4 h-4" />
      <span>{children}</span>
    </Link>
  );

  return (
   <>
    <header className="bg-white/80 backdrop-blur-sm border-b border-slate-200 sticky top-0 z-50">
      <div className="container mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
        {/* Logo */}
        <div className="flex items-center">
          <img src="logo2.png" className="h-12 w-28" alt="MammoAnnotate Pro" />
        </div>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center space-x-1 bg-slate-100/70 rounded-full p-1">
          <NavigationLink 
            href="/" 
            icon={Target}
            isActive={currentPath === '/'}
          >
            AnnotationPro
          </NavigationLink>
          <NavigationLink 
            href="/segmentation" 
            icon={Brain}
            isActive={currentPath === '/segmentation'}
          >
            AI Segmentation
          </NavigationLink>
          <NavigationLink 
            href="/MyAnnotationHistory" 
            icon={History}
            isActive={currentPath === '/MyAnnotationHistory'}
          >
            My History
          </NavigationLink>
        </nav>

        {/* Right Section */}
        <div className="flex items-center space-x-2">
          {/* Hamburger for mobile */}
          <button
            className="md:hidden p-2 rounded-full text-slate-500 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            onClick={() => setShowUserMenu(!showUserMenu)}
            aria-label="Open menu"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          {/* User/Profile */}
          <div className="relative">
            <button
              onClick={() => setShowProfileModal(true)}
              className="flex items-center space-x-2 p-1.5 pr-3 rounded-full hover:bg-slate-100 transition-colors"
            >
              {currentUser.avatar ? (
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  className="w-8 h-8 rounded-full object-cover shadow-sm"
                />
              ) : (
                <div className="w-8 h-8 bg-indigo-600 rounded-full flex items-center justify-center shadow-sm">
                  <span className="text-white text-sm font-semibold">
                    {getUserInitials(currentUser.name)}
                  </span>
                </div>
              )}
              <span className="hidden sm:block text-sm font-medium text-slate-900">{currentUser.name}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Dropdown */}
      {showUserMenu && (
        <nav className="md:hidden bg-white border-t border-slate-200 shadow-md">
          <div className="flex flex-col gap-1 py-2 px-3">
            <NavigationLink 
              href="/" 
              icon={Target}
              isActive={currentPath === '/'}
            >
              AnnotationPro
            </NavigationLink>
            <NavigationLink 
              href="/segmentation" 
              icon={Brain}
              isActive={currentPath === '/segmentation'}
            >
              AI Segmentation
            </NavigationLink>
            <NavigationLink 
              href="/MyAnnotationHistory" 
              icon={History}
              isActive={currentPath === '/MyAnnotationHistory'}
            >
              My History
            </NavigationLink>
          </div>
        </nav>
      )}

    </header>

    {/* Profile Settings Modal */}
    <ProfileSettingsModal
      isOpen={showProfileModal}
      onClose={() => setShowProfileModal(false)}
      currentUser={currentUser}
      onUserUpdate={handleUserUpdate}
    />
  </>
  );
}