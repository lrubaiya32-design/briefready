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
  {
    label: "Logo job",
    text: "Need a logo for my tea shop. Something catchy. I want 3 revisions and PNG and SVG files. Please send the source files too.",
  },
  {
    label: "Hindi request",
    text: "नमस्ते, मुझे अपनी बेकरी के लिए एक आधुनिक वेबसाइट चाहिए। 5 पेज होने चाहिए। बजट ₹20,000 है। फोटो और मेनू हम देंगे। 15 मार्च तक जल्दी चाहिए।",
  },
  {
    label: "Bengali request",
    text: "আমার দোকানের জন্য একটা সুন্দর ওয়েবসাইট চাই। ৫ পেজ লাগবে। বাজেট ১৫০০০ টাকা। ছবি আমরা দেব। তাড়াতাড়ি করে দিন।",
  },
];
