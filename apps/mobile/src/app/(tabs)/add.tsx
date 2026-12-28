import { Redirect } from 'expo-router';

/** The "+" is no page (navigation/tabs.ts › ADD): the bar asks for a route behind every item, and a link to this one opens Today. */
export default function AddRoute() {
  return <Redirect href="/" />;
}
