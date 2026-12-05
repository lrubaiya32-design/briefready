export interface Sample {
  label: string;
  text: string;
}

/** Sample requests offered on the main screen. */
export const SAMPLES: Sample[] = [
  {
    label: "Short and vague",
    text: "Build a modern website quickly",
  },
  {
    label: "Client email",
    text: `Hi there,

We run a small bakery and need a website with 5 pages (home, menu, about, contact and orders). It should have a contact form and online ordering. We will send you the photos and menu text next week.

Please use our existing logo. Budget is £1,500 and we'd love it live by March 14. Something clean and professional!

Thanks,
Sam`,
  },
  {
    label: "Messy chat message",
    text: "hey!! can u make an app for my gym asap? needs booking and payments, simple + user friendly. android and ios pls",
  },
];
