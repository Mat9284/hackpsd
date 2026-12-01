"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { parseTags, SchematicFields, type SchematicFieldValues } from "@/components/schematic-fields";
import { deleteSchematic, updateSchematic } from "@/app/actions";

export function OwnerActions({
  schematicId,
  initial,
  categories,
}: {
  schematicId: string;
  initial: SchematicFieldValues;
  categories: { slug: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(initial);
  const [saving, startSave] = useTransition();
  const [deleting, startDelete] = useTransition();

  return (
    <div className="flex gap-2">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm">
            <PencilIcon /> Edit
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit schematic</DialogTitle>
            <DialogDescription>The file itself can’t be changed. Upload a new version instead.</DialogDescription>
          </DialogHeader>
          <form
            id="edit-schematic"
            onSubmit={(e) => {
              e.preventDefault();
              startSave(async () => {
                const res = await updateSchematic(schematicId, { ...values, tags: parseTags(values.tags) });
                if (res.ok) {
                  toast.success("Changes saved");
                  setOpen(false);
                  router.refresh();
                } else toast.error(res.error);
              });
            }}
          >
            <SchematicFields values={values} onChange={(p) => setValues((v) => ({ ...v, ...p }))} categories={categories} />
          </form>
          <DialogFooter>
            <Button type="submit" form="edit-schematic" disabled={saving}>
              {saving && <Spinner />} Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
            <Trash2Icon /> Delete
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this schematic?</AlertDialogTitle>
            <AlertDialogDescription>
              The file, screenshots, likes and download count are removed permanently.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                startDelete(async () => {
                  const res = await deleteSchematic(schematicId);
                  if (res.ok) {
                    toast.success("Schematic deleted");
                    router.push("/dashboard");
                  } else toast.error(res.error);
                });
              }}
            >
              {deleting && <Spinner />} Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
