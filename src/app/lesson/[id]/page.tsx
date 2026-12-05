import { notFound } from "next/navigation";
import { LessonPlayer } from "@/components/lesson/lesson-player";
import { getLesson } from "@/lib/mock-data";

export default async function LessonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!getLesson(id)) {
    notFound();
  }
  return <LessonPlayer lessonId={id} />;
}
