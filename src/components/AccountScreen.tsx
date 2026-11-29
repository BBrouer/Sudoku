import { ChevronRight, Users } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { ApiError, type Group, api } from '@/api/client';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAccount } from '@/lib/account-context';

const message = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Could not reach the server. Check your connection and try again.';

interface AccountScreenProps {
  onBack: () => void;
  onOpenGroup: (group: Group) => void;
  /** Invite code from a /join link, joined once signed in. */
  pendingInvite: string | null;
  onInviteHandled: () => void;
  /** Shown above the sign-in form, e.g. when a magic link failed. */
  notice?: string | null;
}

export function AccountScreen({ onBack, onOpenGroup, pendingInvite, onInviteHandled, notice }: AccountScreenProps) {
  const { me } = useAccount();
  return (
    <Screen title={me?.user ? 'Groups' : 'Sign in'} onBack={onBack}>
      {notice && <p className="rounded-lg border bg-card p-3 text-sm">{notice}</p>}
      {me === null ? null : me.user ? (
        <SignedIn onOpenGroup={onOpenGroup} pendingInvite={pendingInvite} onInviteHandled={onInviteHandled} />
      ) : (
        <SignIn pendingInvite={pendingInvite} />
      )}
    </Screen>
  );
}

function SignIn({ pendingInvite }: { pendingInvite: string | null }) {
  const { setMe } = useAccount();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.requestLogin(email);
      setSent(true);
      if (res.dev) setCode(res.dev.code); // local development only
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setMe(await api.verifyCode(email, code));
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {pendingInvite
          ? 'Sign in to join the group you were invited to.'
          : 'Sign in to play the daily puzzle and compare scores with family and friends in private groups.'}{' '}
        No password needed: we email you a code.
      </p>
      {!sent ? (
        <form onSubmit={send} className="flex flex-col gap-3">
          <label htmlFor="email" className="text-sm font-medium">
            Email
          </label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button size="lg" type="submit" disabled={busy || !email}>
            Email me a code
          </Button>
        </form>
      ) : (
        <form onSubmit={verify} className="flex flex-col gap-3">
          <label htmlFor="code" className="text-sm font-medium">
            Enter the 6-digit code sent to {email}
          </label>
          <Input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={7}
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="text-center text-2xl tracking-[0.4em] tabular-nums"
          />
          <Button size="lg" type="submit" disabled={busy || code.replace(/\s/g, '').length !== 6}>
            Sign in
          </Button>
          <p className="text-xs text-muted-foreground">
            You can also tap the link in the email. It’s valid for 15 minutes.
          </p>
          <div className="flex justify-between">
            <Button
              type="button"
              variant="link"
              className="px-0"
              onClick={() => {
                setSent(false);
                setCode('');
              }}
            >
              Use another email
            </Button>
            <Button type="button" variant="link" className="px-0" disabled={busy} onClick={() => void send()}>
              Send again
            </Button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function SignedIn({
  onOpenGroup,
  pendingInvite,
  onInviteHandled,
}: {
  onOpenGroup: (group: Group) => void;
  pendingInvite: string | null;
  onInviteHandled: () => void;
}) {
  const { me, setMe, refresh } = useAccount();
  const user = me!.user!;
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Join the group from an invite link once signed in and named, so the
  // others see a real name rather than "Player".
  useEffect(() => {
    if (!pendingInvite || !user.displayName) return;
    onInviteHandled();
    api
      .joinGroup(pendingInvite)
      .then(async ({ group }) => {
        await refresh();
        onOpenGroup(group);
      })
      .catch((e) => setError(message(e)));
  }, [pendingInvite, user.displayName, onInviteHandled, onOpenGroup, refresh]);

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    }
  };

  return (
    <>
      {!user.displayName && (
        <Card title="Choose your name">
          <p className="text-sm text-muted-foreground">
            This is what others in your groups will see.
            {pendingInvite && ' You’ll join the group you were invited to next.'}
          </p>
          <NameForm
            initial=""
            onSave={(name) =>
              run(async () => {
                const { user: u } = await api.setDisplayName(name);
                setMe({ ...me!, user: u });
              })
            }
          />
        </Card>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-sm font-medium text-muted-foreground">Your groups</h2>
        {me!.groups.length === 0 ? (
          <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
            You’re not in a group yet. Create one and share the invite code, or join with a code someone sent you.
          </p>
        ) : (
          <div className="flex flex-col divide-y rounded-xl border bg-card">
            {me!.groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onOpenGroup(g)}
                className="flex items-center gap-3 p-4 text-left hover:bg-accent"
              >
                <Users className="size-5 text-muted-foreground" />
                <span className="flex-1">
                  <span className="block font-medium">{g.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {g.memberCount} {g.memberCount === 1 ? 'member' : 'members'}
                  </span>
                </span>
                <ChevronRight className="size-5 text-muted-foreground" />
              </button>
            ))}
          </div>
        )}
      </section>

      <Card title="Create a group">
        <SingleFieldForm
          label="Group name"
          placeholder="e.g. Family"
          action="Create"
          maxLength={40}
          onSubmit={(name) =>
            run(async () => {
              const { group } = await api.createGroup(name);
              await refresh();
              onOpenGroup(group);
            })
          }
        />
      </Card>

      <Card title="Join a group">
        <SingleFieldForm
          label="Invite code"
          placeholder="8-character code"
          action="Join"
          maxLength={12}
          autoCapitalize="characters"
          onSubmit={(code) =>
            run(async () => {
              const { group } = await api.joinGroup(code);
              await refresh();
              onOpenGroup(group);
            })
          }
        />
      </Card>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Card title="Account">
        <p className="text-sm text-muted-foreground">Signed in as {user.email}</p>
        {user.displayName && (
          <NameForm
            initial={user.displayName}
            onSave={(name) =>
              run(async () => {
                const { user: u } = await api.setDisplayName(name);
                setMe({ ...me!, user: u });
              })
            }
          />
        )}
        <div className="flex gap-2 pt-1">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() =>
              run(async () => {
                await api.logout();
                setMe({ user: null, groups: [] });
              })
            }
          >
            Sign out
          </Button>
          <Button variant="ghost" className="flex-1 text-destructive" onClick={() => setConfirmDelete(true)}>
            Delete account
          </Button>
        </div>
      </Card>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              This removes your account, your scores and your group memberships. Groups you own pass to another member.
              Your games and statistics on this device are kept.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              size="lg"
              variant="destructive"
              onClick={() =>
                run(async () => {
                  await api.deleteAccount();
                  setConfirmDelete(false);
                  setMe({ user: null, groups: [] });
                })
              }
            >
              Delete account
            </Button>
            <Button size="lg" variant="outline" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function NameForm({ initial, onSave }: { initial: string; onSave: (name: string) => Promise<void> }) {
  return (
    <SingleFieldForm
      label="Display name"
      initial={initial}
      action="Save"
      maxLength={24}
      autoComplete="nickname"
      onSubmit={onSave}
    />
  );
}

function SingleFieldForm({
  label,
  action,
  initial = '',
  placeholder,
  maxLength,
  autoComplete,
  autoCapitalize,
  onSubmit,
}: {
  label: string;
  action: string;
  initial?: string;
  placeholder?: string;
  maxLength: number;
  autoComplete?: string;
  autoCapitalize?: string;
  onSubmit: (value: string) => Promise<void>;
}) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSubmit(value.trim());
        setBusy(false);
        if (!initial) setValue('');
      }}
    >
      <Input
        aria-label={label}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete={autoComplete}
        autoCapitalize={autoCapitalize}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <Button type="submit" size="lg" disabled={busy || !value.trim() || value.trim() === initial}>
        {action}
      </Button>
    </form>
  );
}
