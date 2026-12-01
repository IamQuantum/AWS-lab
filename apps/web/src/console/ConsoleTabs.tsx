import { useState, type ComponentType } from "react";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TerminalPanel } from "@/terminal/TerminalPanel";
import { LaunchInstanceForm } from "./ec2Forms";
import { AddInboundRuleForm, CreateSecurityGroupForm } from "./networkForms";
import { AttachExistingPolicyForm, CreateAndAttachPolicyForm, CreateInstanceProfileForm, CreateRoleForm, PutRolePolicyForm } from "./iamForms";
import { CreateBucketForm, PutBucketPolicyForm, PutObjectForm, PutPublicAccessBlockForm } from "./s3Forms";

// The console's form list. Each entry is one AWS action (or a short sequence) the learner can run.
export const FORMS: { id: string; label: string; Form: ComponentType }[] = [
  { id: "create-bucket", label: "S3 · Create bucket", Form: CreateBucketForm },
  { id: "put-object", label: "S3 · Upload object", Form: PutObjectForm },
  { id: "bucket-policy", label: "S3 · Bucket policy", Form: PutBucketPolicyForm },
  { id: "public-access-block", label: "S3 · Public Access Block", Form: PutPublicAccessBlockForm },
  { id: "create-role", label: "IAM · Create role", Form: CreateRoleForm },
  { id: "inline-policy", label: "IAM · Inline policy", Form: PutRolePolicyForm },
  { id: "managed-policy", label: "IAM · Create and attach policy", Form: CreateAndAttachPolicyForm },
  { id: "attach-policy", label: "IAM · Attach existing policy", Form: AttachExistingPolicyForm },
  { id: "instance-profile", label: "IAM · Create instance profile", Form: CreateInstanceProfileForm },
  { id: "security-group", label: "EC2 · Create security group", Form: CreateSecurityGroupForm },
  { id: "inbound-rule", label: "EC2 · Add inbound rule", Form: AddInboundRuleForm },
  { id: "launch-instance", label: "EC2 · Launch instance", Form: LaunchInstanceForm },
];

export function ConsoleTabs() {
  const [formId, setFormId] = useState(FORMS[0].id);
  const { Form } = FORMS.find((f) => f.id === formId) ?? FORMS[0];
  return (
    <Tabs defaultValue="console" className="flex h-full flex-col bg-bg">
      <TabsList className="shrink-0">
        <TabsTrigger value="console">Console</TabsTrigger>
        <TabsTrigger value="terminal">Terminal</TabsTrigger>
      </TabsList>
      <TabsContent value="console" className="min-h-0 flex-1 overflow-auto p-3">
        <div className="mb-3 flex max-w-md flex-col gap-1.5">
          <Label htmlFor="console-form" className="text-xs text-text-label">Action</Label>
          <NativeSelect id="console-form" value={formId} onChange={(e) => setFormId(e.target.value)}>
            {FORMS.map((f) => <NativeSelectOption key={f.id} value={f.id}>{f.label}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className="max-w-md">
          {/* key: switching forms starts the new one empty */}
          <Form key={formId} />
        </div>
      </TabsContent>
      {/* forceMount: the terminal stays mounted while hidden, so its scrollback survives a trip to the Console. */}
      <TabsContent value="terminal" forceMount className="min-h-0 flex-1 p-3 data-[state=inactive]:hidden">
        <TerminalPanel />
      </TabsContent>
    </Tabs>
  );
}
