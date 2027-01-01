import type { ComboItem } from '../components/ui/Combobox';

/**
 * Everyday words for each support, so people can type what they need without knowing the official name.
 * `hint` is the short explanation shown beside the suggestion. A support with no entry here is still found by its name.
 */
const WORDS: Record<string, { hint: string; words: string }> = {
  'Behaviour support': { hint: 'Positive behaviour plans', words: 'behavior behavioural challenging pbs autism' },
  'Community access': { hint: 'Getting out, activities', words: 'outings outing activities activity going out shopping groups group day program recreation sport' },
  'Domestic assistance': { hint: 'Cleaning, laundry', words: 'cleaning cleaner clean laundry washing ironing housework household house home help chores gardening garden' },
  'Meal preparation': { hint: 'Cooking, meals', words: 'meals cooking cook food eating lunch dinner' },
  'Nursing': { hint: 'Nurse visits, wound care', words: 'nurse nurses wound catheter injection injections medication medicine continence clinical' },
  'Overnight support': { hint: 'Help during the night', words: 'night nights sleepover sleep' },
  'Personal care': { hint: 'Showering, dressing', words: 'showering shower bathing bath dressing dress toileting toilet hygiene grooming washing medication' },
  'Social support': { hint: 'Company, meeting people', words: 'company companion companionship friend friends friendship lonely visiting visits' },
  'Support coordination': { hint: 'Help using your NDIS plan', words: 'coordinator coordinators coordinate coordinating co-ordinator co-ordination recovery coach coaching' },
  'Therapy assistant': { hint: 'Helps with therapy exercises', words: 'therapist exercises exercise allied health' },
  'Transport': { hint: 'Lifts to appointments', words: 'lift lifts driver driving drive car taxi travel appointments appointment' },
};

const FILLER = new Set(['i', 'a', 'an', 'the', 'and', 'or', 'to', 'for', 'of', 'in', 'at', 'on', 'my', 'me', 'we', 'with', 'need', 'needs', 'want', 'some', 'someone', 'help', 'support', 'care', 'assistance']);
const split = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** Supports that fit the typed words, best first. A word in the support's own name counts for more than an everyday word. */
export function findSupports(text: string, services: string[], limit = 5): ComboItem[] {
  const typed = split(text);
  if (typed.join('').length < 2) return [];
  const useful = typed.filter((word) => !FILLER.has(word) && word.length > 1);
  const search = useful.length ? useful : typed.filter((word) => word.length > 1);
  return services
    .map((name) => {
      const own = split(name);
      const everyday = split(WORDS[name]?.words ?? '');
      const score = search.reduce((sum, word) => sum + (own.some((w) => w.startsWith(word)) ? 2 : everyday.some((w) => w.startsWith(word)) ? 1 : 0), 0);
      return { name, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(({ name }) => ({ key: name, label: name, hint: WORDS[name]?.hint }));
}
