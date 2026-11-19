import type { Metadata } from "next";
import { BookForm } from "./book-form";

export const metadata: Metadata = { title: "Book an appointment | KP HMS Patient Portal" };

export default function Page() {
  return <BookForm />;
}
