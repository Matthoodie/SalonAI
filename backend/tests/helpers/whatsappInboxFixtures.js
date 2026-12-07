export const config = { accountId:'111111111', phoneId:'222222222' }
export const env = { APP_ENV:'test',WHATSAPP_WEBHOOK_MODE:'receive-only',WHATSAPP_APP_SECRET:'a'.repeat(32),WHATSAPP_VERIFY_TOKEN:'t'.repeat(40),WHATSAPP_MESSAGING_ACCOUNT_ID:config.accountId,WHATSAPP_PHONE_NUMBER_ID:config.phoneId }
export const message = (id='wamid.synthetic') => ({ id,from:'synthetic-sender',timestamp:'1796575743',type:'text',text:{body:'Synthetic inbox test'} })
export const payload = (items=[message()],cfg=config,field='messages') => ({object:'whatsapp_business_account',entry:[{id:cfg.accountId,changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:cfg.phoneId},[field]:items}}]}]})
export const status = (state='delivered',timestamp='1796575744') => ({id:'wamid.synthetic',recipient_id:'synthetic-recipient',timestamp,status:state})
