const names=new Intl.Collator("ja",{numeric:true});

export function sortDirectionLabel(key,descending){
  const labels={
    name:["あいうえお順","逆順"],rank:["可能優先","不足優先"],original:["標準順","逆順"],
    ap:["少ない順","多い順"],ct:["短い順","長い順"],range:["近い順","遠い順"]
  }[key]||["低い順","高い順"];
  return (descending?"↓ ":"↑ ")+labels[Number(descending)];
}

// Keep missing values at the end and equal values in their original order.
export function compareListRows(a,b,key,descending){
  const left=a[key],right=b[key];
  const missing=value=>value==null||value===""||key==="tier"&&!Number(value);
  if(missing(left)!==missing(right))return missing(left)?1:-1;
  const delta=key==="name"?names.compare(left,right):Number(left)-Number(right);
  return (descending?-delta:delta)||a.original-b.original;
}
