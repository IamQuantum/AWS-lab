// Terminal demo of the flagship permission story: npm run demo -w @aws-lab/engine
import { USER_ACTOR, authorize, createState, execute, roleArn, type AuthDecision, type State } from "../src/index";
import { addRole, allow, deny, policy } from "../src/testing/builders";

const OBJECT_ARN = "arn:aws:s3:::reports/q1.txt";
let state: State = addRole(createState(), "app"); // IAM handlers arrive in phase 2, so the role is seeded directly

function run(actor: string, action: string, params: Record<string, unknown>): void {
  const r = execute(state, { service: "s3", action, params, actor });
  let outcome: string;
  if (r.ok) {
    // For reads, also show why access was granted, from the same authorize() the engine used.
    outcome = action === "GetObject" ? `OK (${authorize(state, actor, "s3:GetObject", OBJECT_ARN).message})` : "OK";
  } else {
    const why = (r.error.details as AuthDecision | undefined)?.message;
    outcome = why ? `${r.error.code} (${why})` : `${r.error.code}: ${r.error.message}`;
  }
  console.log(`${actor.padEnd(9)} ${action.padEnd(16)} ${outcome}`);
  state = r.state;
}

run(USER_ACTOR, "CreateBucket", { Bucket: "reports" });
run(USER_ACTOR, "PutObject", { Bucket: "reports", Key: "q1.txt", Body: "hello" });
run("role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" });
run(USER_ACTOR, "PutBucketPolicy", { Bucket: "reports",
  Policy: policy(allow("s3:GetObject", "arn:aws:s3:::reports/*", { AWS: roleArn("app") })) });
run("role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" });
run(USER_ACTOR, "PutBucketPolicy", { Bucket: "reports", Policy: policy(deny("s3:GetObject", "arn:aws:s3:::reports/*", "*")) });
run("role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" });
run(USER_ACTOR, "GetObject", { Bucket: "reports", Key: "q1.txt" });

console.log("\nFinal decision for role:app reading q1.txt:");
console.log(JSON.stringify(authorize(state, "role:app", "s3:GetObject", OBJECT_ARN), null, 2));
