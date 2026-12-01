import { policyArn } from "@aws-lab/engine";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { CommandForm, Field } from "./CommandForm";
import { EC2_TRUST_JSON } from "./ec2Trust";
import { readPolicyExample } from "./examples";
import { useBucketNames, usePolicyNames, useRoleNames } from "./useNames";

function RoleSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const names = useRoleNames();
  return (
    <Field label="Role">
      {(id) => (
        <NativeSelect id={id} required value={value} onChange={(e) => onChange(e.target.value)}>
          <NativeSelectOption value="">{names.length ? "Choose a role" : "Create a role first"}</NativeSelectOption>
          {names.map((n) => <NativeSelectOption key={n} value={n}>{n}</NativeSelectOption>)}
        </NativeSelect>
      )}
    </Field>
  );
}

function PolicyBox({ label, value, onChange, example }: { label: string; value: string; onChange: (v: string) => void; example?: () => string }) {
  return (
    <>
      <Field label={label}>
        {(id) => <Textarea id={id} required value={value} onChange={(e) => onChange(e.target.value)} rows={8} spellCheck={false} className="font-mono text-xs" />}
      </Field>
      {example && (
        <div>
          <Button type="button" variant="outline" size="xs" onClick={() => onChange(example())}>Insert example</Button>
        </div>
      )}
    </>
  );
}

// A read policy on the first bucket; a placeholder name when there is none yet.
function useReadExample(): () => string {
  const [firstBucket] = useBucketNames();
  return () => readPolicyExample(firstBucket ?? "my-bucket");
}

export function CreateRoleForm() {
  const [name, setName] = useState("");
  const [trust, setTrust] = useState(EC2_TRUST_JSON);
  return (
    <CommandForm title="Create role" submitLabel="Create role"
      commands={() => [{ service: "iam", action: "CreateRole", params: { RoleName: name, AssumeRolePolicyDocument: trust } }]}>
      <Field label="Role name">{(id) => <Input id={id} required value={name} onChange={(e) => setName(e.target.value)} placeholder="app" />}</Field>
      <PolicyBox label="Trust policy JSON" value={trust} onChange={setTrust} />
    </CommandForm>
  );
}

export function PutRolePolicyForm() {
  const [role, setRole] = useState("");
  const [name, setName] = useState("");
  const [doc, setDoc] = useState("");
  const example = useReadExample();
  return (
    <CommandForm title="Inline policy" submitLabel="Save inline policy"
      commands={() => [{ service: "iam", action: "PutRolePolicy", params: { RoleName: role, PolicyName: name, PolicyDocument: doc } }]}>
      <RoleSelect value={role} onChange={setRole} />
      <Field label="Policy name">{(id) => <Input id={id} required value={name} onChange={(e) => setName(e.target.value)} placeholder="read-reports" />}</Field>
      <PolicyBox label="Policy JSON" value={doc} onChange={setDoc} example={example} />
    </CommandForm>
  );
}

export function CreateAndAttachPolicyForm() {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [doc, setDoc] = useState("");
  const example = useReadExample();
  return (
    <CommandForm title="Create and attach policy" submitLabel="Create and attach"
      // Attach runs only if CreatePolicy succeeded (CommandForm stops at the first failure).
      commands={() => [
        { service: "iam", action: "CreatePolicy", params: { PolicyName: name, PolicyDocument: doc } },
        { service: "iam", action: "AttachRolePolicy", params: { RoleName: role, PolicyArn: policyArn(name) } },
      ]}>
      <Field label="Policy name">{(id) => <Input id={id} required value={name} onChange={(e) => setName(e.target.value)} placeholder="ReadReports" />}</Field>
      <RoleSelect value={role} onChange={setRole} />
      <PolicyBox label="Policy JSON" value={doc} onChange={setDoc} example={example} />
    </CommandForm>
  );
}

export function AttachExistingPolicyForm() {
  const names = usePolicyNames();
  const [policy, setPolicy] = useState("");
  const [role, setRole] = useState("");
  return (
    <CommandForm title="Attach existing policy" submitLabel="Attach policy"
      commands={() => [{ service: "iam", action: "AttachRolePolicy", params: { RoleName: role, PolicyArn: policyArn(policy) } }]}>
      <Field label="Policy">
        {(id) => (
          <NativeSelect id={id} required value={policy} onChange={(e) => setPolicy(e.target.value)}>
            <NativeSelectOption value="">{names.length ? "Choose a policy" : "Create a policy first"}</NativeSelectOption>
            {names.map((n) => <NativeSelectOption key={n} value={n}>{n}</NativeSelectOption>)}
          </NativeSelect>
        )}
      </Field>
      <RoleSelect value={role} onChange={setRole} />
    </CommandForm>
  );
}

export function CreateInstanceProfileForm() {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  return (
    <CommandForm title="Create instance profile" submitLabel="Create profile"
      // The role is added only if the profile was created (CommandForm stops at the first failure).
      commands={() => [
        { service: "iam", action: "CreateInstanceProfile", params: { InstanceProfileName: name } },
        { service: "iam", action: "AddRoleToInstanceProfile", params: { InstanceProfileName: name, RoleName: role } },
      ]}>
      <Field label="Profile name">{(id) => <Input id={id} required value={name} onChange={(e) => setName(e.target.value)} placeholder="web" />}</Field>
      <RoleSelect value={role} onChange={setRole} />
    </CommandForm>
  );
}
