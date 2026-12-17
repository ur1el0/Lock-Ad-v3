import { useState, useEffect, useRef } from "react";
import { getEmergencyContacts, addEmergencyContact, deleteEmergencyContact } from "../api/emergency";
import { APIError } from "../api/client";
import { useAuth } from "../hooks/useAuth";
import { ShieldAlert, Trash2, UserPlus, Phone, AlertCircle, ShieldCheck } from "lucide-react";

export function EmergencyContactsPage() {
    const { user } = useAuth();
    const [contacts, setContacts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Form state
    const [name, setName] = useState('');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [relationship, setRelationship] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const deleteDialogRef = useRef(null);

    useEffect(() => {
        const dialog = deleteDialogRef.current;
        if (!dialog) return;
        if (deleteTarget && !dialog.open) {
            if (typeof dialog.showModal === 'function') {
                dialog.showModal();
            } else {
                dialog.setAttribute('open', '');
            }
        } else if (!deleteTarget && dialog.open) {
            if (typeof dialog.close === 'function') {
                dialog.close();
            } else {
                dialog.removeAttribute('open');
            }
        }
    }, [deleteTarget]);

    useEffect(() => {
        let active = true;

        getEmergencyContacts()
            .then(data => {
                if (active) setContacts(data);
            })
            .catch(err => {
                console.error(err);
                if (active) {
                    setError(err instanceof APIError
                        ? err.message
                        : 'We couldn’t load your emergency contacts. Check your connection and try again.');
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, []);

    async function handleAddContact(e) {
        e.preventDefault();
        setSubmitting(true);
        setError(null);
        try {
            const newContact = await addEmergencyContact({ name, phone_number: phoneNumber, relationship });
            setContacts([...contacts, newContact]);
            setName('');
            setPhoneNumber('');
            setRelationship('');
        } catch (e) {
            console.error(e);
            setError(e instanceof APIError
                ? e.message
                : 'We couldn’t add this contact. Check the details and try again.');
        } finally {
            setSubmitting(false);
        }
    }

    async function handleConfirmDelete() {
        if (!deleteTarget) return;
        setDeleting(true);
        setError(null);
        try {
            await deleteEmergencyContact(deleteTarget.id);
            setContacts(prev => prev.filter(c => c.id !== deleteTarget.id));
            setDeleteTarget(null);
        } catch (e) {
            console.error(e);
            setError(e instanceof APIError
                ? e.message
                : 'We couldn’t delete this contact. Try again.');
            setDeleteTarget(null);
        } finally {
            setDeleting(false);
        }
    }

    const isAtContactLimit = !user?.is_staff && contacts.length >= 3;

    return (
        <div className="min-h-screen bg-background text-foreground pb-24">
            <title>Emergency Contacts | Lock-Ad</title>
            {/* Header */}
            <header className="sticky top-0 z-20 bg-background/80 backdrop-blur-md border-b border-border px-4 py-4 md:px-8">
                <div className="max-w-2xl mx-auto flex items-center gap-3">
                    <div className="p-2 bg-rose-500/10 rounded-xl">
                        <ShieldAlert className="w-6 h-6 text-rose-700" aria-hidden="true" />
                    </div>
                    <div>
                        <h1 className="text-xl md:text-2xl font-black tracking-tight m-0 text-foreground">
                            Emergency Contacts
                        </h1>
                        <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
                            {user?.is_staff
                                ? 'Manage saved emergency contacts (personal reference list; Lock-Ad does not send automatic alerts).'
                                : 'Save up to 3 trusted contacts for quick reference. Contact removal is administrator-only.'}
                        </p>
                    </div>
                </div>
            </header>

            <main className="max-w-2xl mx-auto px-4 md:px-8 pt-6 space-y-6">
                {error && (
                    <div role="alert" className="flex items-center gap-2 p-4 bg-destructive/10 text-destructive text-sm font-bold rounded-2xl border border-destructive/20">
                        <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                        <p>{error}</p>
                    </div>
                )}

                {/* Contact List Card */}
                <section className="bg-card border border-border rounded-3xl p-5 shadow-sm">
                    <h2 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-4 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        Trusted Network
                    </h2>

                    {loading ? (
                        <div role="status" className="flex justify-center items-center py-8">
                            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" aria-hidden="true"></div>
                            <span className="sr-only">Loading emergency contacts…</span>
                        </div>
                    ) : contacts.length === 0 ? (
                        <div className="text-center py-8">
                            <UserPlus className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" aria-hidden="true" />
                            <p className="text-muted-foreground font-medium">You haven’t added any emergency contacts yet.</p>
                        </div>
                    ) : (
                        <ul className="space-y-3">
                            {contacts.map(contact => (
                                <li key={contact.id} className="flex items-center justify-between gap-3 p-4 bg-muted/40 border border-border/50 rounded-2xl hover:bg-muted/60 transition-colors">
                                    <div className="flex items-center gap-4 min-w-0">
                                        <div className="w-10 h-10 shrink-0 rounded-full bg-primary/10 flex items-center justify-center">
                                            <Phone className="w-5 h-5 text-primary" aria-hidden="true" />
                                        </div>
                                        <div className="min-w-0">
                                            <strong className="block text-foreground font-bold truncate">{contact.name}</strong>
                                            <span className="text-xs text-muted-foreground font-medium break-words">
                                                {contact.phone_number} • {contact.relationship}
                                            </span>
                                        </div>
                                    </div>
                                    {user?.is_staff && (
                                        <button
                                            type="button"
                                            onClick={() => setDeleteTarget(contact)}
                                            className="p-2.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-xl transition-colors"
                                            aria-label={`Delete ${contact.name} from emergency contacts`}
                                        >
                                            <Trash2 className="w-5 h-5" aria-hidden="true" />
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                {/* Add New Contact Form */}
                <section className="bg-card border border-border rounded-3xl p-5 shadow-sm">
                    <h2 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-4 flex items-center gap-2">
                        <UserPlus className="w-4 h-4" aria-hidden="true" />
                        Add New Contact
                    </h2>

                    <form onSubmit={handleAddContact} className="space-y-4">
                        <div className="space-y-1">
                            <label htmlFor="contact-name" className="text-xs font-bold text-foreground ml-1">Name</label>
                            <input 
                                id="contact-name"
                                type="text" 
                                required 
                                value={name} 
                                onChange={e => setName(e.target.value)} 
                                placeholder="Contact's full name" 
                                className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 transition-shadow placeholder:text-muted-foreground/50"
                            />
                        </div>
                        
                        <div className="space-y-1">
                            <label htmlFor="contact-phone" className="text-xs font-bold text-foreground ml-1">Phone number</label>
                            <input 
                                id="contact-phone"
                                type="tel" 
                                required 
                                value={phoneNumber} 
                                onChange={e => setPhoneNumber(e.target.value)} 
                                placeholder="+639..." 
                                className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 transition-shadow placeholder:text-muted-foreground/50"
                            />
                        </div>

                        <div className="space-y-1">
                            <label htmlFor="contact-relationship" className="text-xs font-bold text-foreground ml-1">Relationship</label>
                            <input 
                                id="contact-relationship"
                                type="text" 
                                required 
                                value={relationship} 
                                onChange={e => setRelationship(e.target.value)} 
                                placeholder="Parent, Spouse, Friend..." 
                                className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 transition-shadow placeholder:text-muted-foreground/50"
                            />
                        </div>
                        
                        <button 
                            type="submit" 
                            disabled={submitting || isAtContactLimit} 
                            className="w-full mt-2 flex items-center justify-center gap-2 bg-primary text-primary-foreground font-bold py-3.5 px-4 rounded-xl hover:bg-primary/90 active:scale-[0.98] transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 shadow-sm"
                        >
                            <UserPlus className="w-5 h-5" aria-hidden="true" />
                            {submitting ? 'Adding...' : isAtContactLimit ? 'Max 3 Contacts Allowed' : 'Add Contact'}
                        </button>
                        
                        {isAtContactLimit && (
                            <p className="text-xs text-destructive text-center font-bold mt-2">
                                You have reached the maximum of 3 emergency contacts.
                            </p>
                        )}
                    </form>
                </section>
            </main>

            <dialog
                ref={deleteDialogRef}
                aria-labelledby="delete-contact-dialog-title"
                onCancel={(event) => {
                    event.preventDefault();
                    if (!deleting) setDeleteTarget(null);
                }}
                className="m-auto w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-border bg-background p-6 text-foreground shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm"
            >
                {deleteTarget && (
                    <div className="space-y-4">
                        <div>
                            <h2 id="delete-contact-dialog-title" className="m-0 text-base font-bold text-foreground">
                                Remove emergency contact?
                            </h2>
                            <p className="m-0 mt-1.5 text-sm text-muted-foreground">
                                Remove <strong className="text-foreground">{deleteTarget.name}</strong> from saved emergency contacts?
                            </p>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setDeleteTarget(null)}
                                disabled={deleting}
                                className="px-4 py-2 bg-secondary text-secondary-foreground text-xs font-bold rounded-xl hover:bg-secondary/80 transition-colors disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmDelete}
                                disabled={deleting}
                                className="px-4 py-2 bg-destructive text-destructive-foreground text-xs font-bold rounded-xl hover:bg-destructive/90 transition-colors disabled:opacity-50"
                            >
                                {deleting ? 'Removing…' : 'Remove contact'}
                            </button>
                        </div>
                    </div>
                )}
            </dialog>
        </div>
    );
}
