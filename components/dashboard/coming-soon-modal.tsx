'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Rocket, Lock, Unlock } from 'lucide-react';

interface ComingSoonModalProps {
  onUnlock?: (unlocked: boolean) => void;
}

export function ComingSoonModal({ onUnlock }: ComingSoonModalProps = {}) {
  const [isOpen, setIsOpen] = useState(false);
  const [showUnlock, setShowUnlock] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    // Check if already unlocked
    const isUnlocked = localStorage.getItem('dev-unlock') === 'true';
    if (!isUnlocked) {
      setIsOpen(true);
      onUnlock?.(false);
    } else {
      onUnlock?.(true);
    }
  }, []);

  const handleUnlock = () => {
    if (code === 'Hotm2012') {
      localStorage.setItem('dev-unlock', 'true');
      setIsOpen(false);
      setError('');
      onUnlock?.(true);
    } else {
      setError('Invalid code. Please try again.');
      setCode('');
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleUnlock();
    }
  };

  return (
    <Dialog open={isOpen} modal={true}>
      <DialogContent
        className="sm:max-w-md"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader className="text-center">
          <div className="mx-auto mb-4 h-20 w-20 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
            <Rocket className="h-10 w-10 text-white" />
          </div>
          <DialogTitle className="text-2xl">Portal Coming Soon!</DialogTitle>
          <DialogDescription className="text-base pt-4 pb-4">
            We're working hard to bring you an amazing experience. Your portal dashboard will be available soon.
          </DialogDescription>
        </DialogHeader>

        {!showUnlock ? (
          <div className="space-y-4">
            <Button
              onClick={() => setShowUnlock(true)}
              variant="outline"
              className="w-full"
            >
              <Lock className="h-4 w-4 mr-2" />
              Dev Unlock
            </Button>

            <div className="pt-2">
              <p className="text-xs text-center text-gray-500">
                Questions? Contact your administrator for more information.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Enter Developer Code</label>
              <Input
                type="password"
                placeholder="Enter code..."
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyPress={handleKeyPress}
                className={error ? 'border-red-500' : ''}
              />
              {error && (
                <p className="text-xs text-red-500">{error}</p>
              )}
            </div>

            <div className="flex gap-2">
              <Button
                onClick={() => {
                  setShowUnlock(false);
                  setCode('');
                  setError('');
                }}
                variant="outline"
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={handleUnlock}
                className="flex-1"
              >
                <Unlock className="h-4 w-4 mr-2" />
                Unlock
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
