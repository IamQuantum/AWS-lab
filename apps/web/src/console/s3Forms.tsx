import { bucketId, getResource, type BucketProps } from "@aws-lab/engine";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useLab } from "@/store/labStore";
import { CommandForm, Field } from "./CommandForm";
import { bucketPolicyExample } from "./examples";
import { useBucketNames, useRoleNames } from "./useNames";


function BucketSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const names = useBucketNames();
  return (
    <Field label="Bucket">
      {(id) => (
        <NativeSelect id={id} required value={value} onChange={(e) => onChange(e.target.value)}>
          <NativeSelectOption value="">{names.length ? "Choose a bucket" : "Create a bucket first"}</NativeSelectOption>
          {names.map((n) => <NativeSelectOption key={n} value={n}>{n}</NativeSelectOption>)}
        </NativeSelect>
      )}
    </Field>
  );
}

export function CreateBucketForm() {
  const [bucket, setBucket] = useState("");
  return (
    <CommandForm title="Create bucket" submitLabel="Create bucket"
      commands={() => [{ service: "s3", action: "CreateBucket", params: { Bucket: bucket } }]}>
      <Field label="Bucket name">
        {(id) => <Input id={id} required value={bucket} onChange={(e) => setBucket(e.target.value)} placeholder="reports" />}
      </Field>
    </CommandForm>
  );
}

export function PutObjectForm() {
  const [bucket, setBucket] = useState("");
  const [key, setKey] = useState("");
  const [body, setBody] = useState("");
  return (
    <CommandForm title="Upload object" submitLabel="Upload object"
      commands={() => [{ service: "s3", action: "PutObject", params: { Bucket: bucket, Key: key, Body: body } }]}>
      <BucketSelect value={bucket} onChange={setBucket} />
      <Field label="Key">{(id) => <Input id={id} required value={key} onChange={(e) => setKey(e.target.value)} placeholder="q1.txt" className="font-mono" />}</Field>
      <Field label="Body (text)">{(id) => <Textarea id={id} value={body} onChange={(e) => setBody(e.target.value)} rows={3} />}</Field>
    </CommandForm>
  );
}

export function PutBucketPolicyForm() {
  const [bucket, setBucket] = useState("");
  const [policy, setPolicy] = useState("");
  const [firstBucket] = useBucketNames();
  const [firstRole] = useRoleNames();
  return (
    <CommandForm title="Bucket policy" submitLabel="Save bucket policy"
      // Sent as text: the engine parses it and reports JSON mistakes itself.
      commands={() => [{ service: "s3", action: "PutBucketPolicy", params: { Bucket: bucket, Policy: policy } }]}>
      <BucketSelect value={bucket} onChange={setBucket} />
      <Field label="Policy JSON">
        {(id) => <Textarea id={id} required value={policy} onChange={(e) => setPolicy(e.target.value)} rows={8} spellCheck={false} className="font-mono text-xs" />}
      </Field>
      <div>
        <Button type="button" variant="outline" size="xs"
          onClick={() => setPolicy(bucketPolicyExample(bucket || firstBucket || "my-bucket", firstRole ?? "app"))}>
          Insert example
        </Button>
      </div>
    </CommandForm>
  );
}

export function PutPublicAccessBlockForm() {
  const [bucket, setBucket] = useState("");
  const [blockPolicy, setBlockPolicy] = useState(true);
  const [restrict, setRestrict] = useState(true);
  const state = useLab((s) => s.state);
  // Start the checkboxes from the chosen bucket's current flags, so the form shows the real state.
  const choose = (name: string) => {
    setBucket(name);
    const current = getResource(state, bucketId(name))?.props as BucketProps | undefined;
    if (current) {
      setBlockPolicy(current.blockPublicPolicy);
      setRestrict(current.restrictPublicBuckets);
    }
  };
  const flag = (label: string, checked: boolean, set: (v: boolean) => void) => (
    <div className="flex items-center gap-2">
      <Checkbox id={label} checked={checked} onCheckedChange={(v) => set(v === true)} />
      <Label htmlFor={label} className="font-mono text-xs">{label}</Label>
    </div>
  );
  return (
    <CommandForm title="Public Access Block" submitLabel="Save Public Access Block"
      commands={() => [{ service: "s3", action: "PutPublicAccessBlock",
        params: { Bucket: bucket, PublicAccessBlockConfiguration: { BlockPublicPolicy: blockPolicy, RestrictPublicBuckets: restrict } } }]}>
      <BucketSelect value={bucket} onChange={choose} />
      {flag("BlockPublicPolicy", blockPolicy, setBlockPolicy)}
      {flag("RestrictPublicBuckets", restrict, setRestrict)}
    </CommandForm>
  );
}
